//! What Narrator and other assistive technology meet: each element of the window as what it is (a
//! button, a link, text, a progress bar), with its name and its place. The window is drawn as one
//! picture, so without this it would be one silent rectangle to them. The scene is left out: it
//! says nothing the words don't.

// Windows' own names, which a `match` takes for a constant's badly written.
#![allow(non_upper_case_globals)]

use std::sync::{Arc, Mutex, MutexGuard};

use windows::Win32::Foundation::{HWND, LPARAM, POINT, WPARAM};
use windows::Win32::Graphics::Gdi::ClientToScreen;
use windows::Win32::System::Com::SAFEARRAY;
use windows::Win32::System::Ole::{SafeArrayCreateVector, SafeArrayPutElement};
use windows::Win32::System::Variant::{VARIANT, VT_I4};
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, WM_APP};
use windows_core::{BOOL, BSTR, ComObject, Error, IUnknown, IUnknownImpl, Interface, Result, implement};

use crate::view::{Id, Item, Look, Rect};

/// Asks the window to press, or to focus, the element whose place is in `wParam`.
pub const PRESS: u32 = WM_APP + 2;
pub const FOCUS: u32 = WM_APP + 3;

/// The window as it is now, for them to read.
pub struct Seen {
    pub window: HWND,
    pub scale: f32,
    pub name: String,
    pub items: Vec<Item>,
    pub focus: Option<Id>,
    pub percent: u32,
}
// The window's handle is only a number here, and posting to it is allowed from any thread.
unsafe impl Send for Seen {}

type Shared = Arc<Mutex<Seen>>;

fn look(seen: &Shared) -> MutexGuard<'_, Seen> {
    seen.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// No element, or no such pattern: an answer, not an error.
fn nothing<T>() -> Result<T> {
    Err(Error::empty())
}

fn on_screen(seen: &Seen, rect: Rect) -> UiaRect {
    let mut origin = POINT::default();
    let _ = unsafe { ClientToScreen(seen.window, &mut origin) };
    let scale = f64::from(seen.scale);
    UiaRect {
        left: f64::from(origin.x) + f64::from(rect.x) * scale,
        top: f64::from(origin.y) + f64::from(rect.y) * scale,
        width: f64::from(rect.w) * scale,
        height: f64::from(rect.h) * scale,
    }
}

#[implement(IRawElementProviderSimple, IRawElementProviderFragment, IRawElementProviderFragmentRoot)]
pub struct Root {
    seen: Shared,
}

impl Root {
    pub fn create(seen: Seen) -> (ComObject<Root>, Shared) {
        let seen = Arc::new(Mutex::new(seen));
        (ComObject::new(Root { seen: seen.clone() }), seen)
    }
}

/// Says something the person didn't ask for: `at_once` over whatever is being read.
pub fn announce(root: &ComObject<Root>, words: &str, at_once: bool) {
    let how = if at_once {
        NotificationProcessing_ImportantMostRecent
    } else {
        NotificationProcessing_MostRecent
    };
    unsafe {
        let _ = UiaRaiseNotificationEvent(
            &root.to_interface::<IRawElementProviderSimple>(),
            NotificationKind_Other,
            how,
            &BSTR::from(words),
            &BSTR::from("save-state-setup"),
        );
    }
}

/// The focus has moved to `id`.
pub fn focused(root: &ComObject<Root>, id: Id) {
    let part: IRawElementProviderSimple =
        Part { seen: root.seen.clone(), id, root: root.to_interface() }.into();
    let _ = unsafe { UiaRaiseAutomationEvent(&part, UIA_AutomationFocusChangedEventId) };
}

/// The elements are others now, for whoever keeps a list of them.
pub fn rebuilt(root: &ComObject<Root>) {
    let whole = root.to_interface::<IRawElementProviderSimple>();
    let _ = unsafe {
        UiaRaiseStructureChangedEvent(&whole, StructureChangeType_ChildrenInvalidated, std::ptr::null_mut(), 0)
    };
}

fn changed(root: &ComObject<Root>, id: Id, property: UIA_PROPERTY_ID, from: VARIANT, to: VARIANT) {
    let part: IRawElementProviderSimple =
        Part { seen: root.seen.clone(), id, root: root.to_interface() }.into();
    let _ = unsafe { UiaRaiseAutomationPropertyChangedEvent(&part, property, &from, &to) };
}

/// A button that says something else now.
pub fn renamed(root: &ComObject<Root>, id: Id, from: &str, to: &str) {
    changed(root, id, UIA_NamePropertyId, from.into(), to.into());
}

/// The progress bar has moved on.
pub fn progressed(root: &ComObject<Root>, from: u32, to: u32) {
    changed(root, Id::Number, UIA_RangeValueValuePropertyId, f64::from(from).into(), f64::from(to).into());
}

impl Root_Impl {
    fn part(&self, id: Id) -> IRawElementProviderFragment {
        Part { seen: self.seen.clone(), id, root: self.to_interface() }.into()
    }
}

impl IRawElementProviderSimple_Impl for Root_Impl {
    fn ProviderOptions(&self) -> Result<ProviderOptions> {
        Ok(ProviderOptions_ServerSideProvider | ProviderOptions_UseComThreading)
    }
    fn GetPatternProvider(&self, _: UIA_PATTERN_ID) -> Result<IUnknown> {
        nothing()
    }
    fn GetPropertyValue(&self, property: UIA_PROPERTY_ID) -> Result<VARIANT> {
        match property {
            UIA_NamePropertyId => Ok(look(&self.seen).name.as_str().into()),
            UIA_ControlTypePropertyId => Ok(UIA_WindowControlTypeId.0.into()),
            UIA_AutomationIdPropertyId => Ok("SaveStateSetup".into()),
            _ => nothing(),
        }
    }
    fn HostRawElementProvider(&self) -> Result<IRawElementProviderSimple> {
        let window = look(&self.seen).window;
        unsafe { UiaHostProviderFromHwnd(window) }
    }
}

impl IRawElementProviderFragment_Impl for Root_Impl {
    fn Navigate(&self, direction: NavigateDirection) -> Result<IRawElementProviderFragment> {
        let seen = look(&self.seen);
        let item = match direction {
            NavigateDirection_FirstChild => seen.items.first(),
            NavigateDirection_LastChild => seen.items.last(),
            _ => None,
        };
        item.map_or_else(nothing, |item| Ok(self.part(item.id)))
    }
    fn GetRuntimeId(&self) -> Result<*mut SAFEARRAY> {
        // The window's own.
        nothing()
    }
    fn BoundingRectangle(&self) -> Result<UiaRect> {
        // The window's own.
        Ok(UiaRect::default())
    }
    fn GetEmbeddedFragmentRoots(&self) -> Result<*mut SAFEARRAY> {
        nothing()
    }
    fn SetFocus(&self) -> Result<()> {
        Ok(())
    }
    fn FragmentRoot(&self) -> Result<IRawElementProviderFragmentRoot> {
        Ok(self.to_interface())
    }
}

impl IRawElementProviderFragmentRoot_Impl for Root_Impl {
    fn ElementProviderFromPoint(&self, x: f64, y: f64) -> Result<IRawElementProviderFragment> {
        let seen = look(&self.seen);
        let found = seen.items.iter().find(|item| {
            let at = on_screen(&seen, item.rect);
            x >= at.left && x < at.left + at.width && y >= at.top && y < at.top + at.height
        });
        Ok(found.map_or_else(|| self.to_interface(), |item| self.part(item.id)))
    }
    fn GetFocus(&self) -> Result<IRawElementProviderFragment> {
        look(&self.seen).focus.map_or_else(nothing, |id| Ok(self.part(id)))
    }
}

/// One element. It is known by its `Id`, so one that has gone from the window says so.
#[implement(
    IRawElementProviderSimple,
    IRawElementProviderFragment,
    IInvokeProvider,
    IRangeValueProvider
)]
struct Part {
    seen: Shared,
    id: Id,
    root: IRawElementProviderFragmentRoot,
}

impl Part_Impl {
    fn item<T>(&self, answer: impl FnOnce(&Seen, &Item, usize) -> T) -> Result<T> {
        let seen = look(&self.seen);
        match seen.items.iter().position(|item| item.id == self.id) {
            Some(place) => Ok(answer(&seen, &seen.items[place], place)),
            None => Err(windows_core::HRESULT(UIA_E_ELEMENTNOTAVAILABLE as i32).into()),
        }
    }
    fn tell(&self, message: u32) -> Result<()> {
        let window = look(&self.seen).window;
        unsafe { PostMessageW(Some(window), message, WPARAM(self.id as usize), LPARAM(0)) }
    }
}

impl IRawElementProviderSimple_Impl for Part_Impl {
    fn ProviderOptions(&self) -> Result<ProviderOptions> {
        Ok(ProviderOptions_ServerSideProvider | ProviderOptions_UseComThreading)
    }
    fn GetPatternProvider(&self, pattern: UIA_PATTERN_ID) -> Result<IUnknown> {
        let look = self.item(|_, item, _| item.look)?;
        match pattern {
            UIA_InvokePatternId if look.pressed() => Ok(self.to_interface::<IInvokeProvider>().cast()?),
            UIA_RangeValuePatternId if look == Look::Number => {
                Ok(self.to_interface::<IRangeValueProvider>().cast()?)
            }
            _ => nothing(),
        }
    }
    fn GetPropertyValue(&self, property: UIA_PROPERTY_ID) -> Result<VARIANT> {
        self.item(|seen, item, _| {
            Ok(match property {
                // The bar is named by what is being done.
                UIA_NamePropertyId if item.look == Look::Number => {
                    let step = seen.items.iter().find(|item| item.id == Id::Step);
                    step.map_or("", Item::name).into()
                }
                UIA_NamePropertyId => item.name().into(),
                UIA_AutomationIdPropertyId => format!("{:?}", item.id).as_str().into(),
                UIA_ControlTypePropertyId => match item.look {
                    Look::Link => UIA_HyperlinkControlTypeId,
                    Look::Number => UIA_ProgressBarControlTypeId,
                    look if look.pressed() => UIA_ButtonControlTypeId,
                    _ => UIA_TextControlTypeId,
                }
                .0
                .into(),
                UIA_IsEnabledPropertyId => item.enabled.into(),
                UIA_IsKeyboardFocusablePropertyId => (item.look.pressed() && item.enabled).into(),
                UIA_HasKeyboardFocusPropertyId => (seen.focus == Some(item.id)).into(),
                UIA_IsContentElementPropertyId | UIA_IsControlElementPropertyId => true.into(),
                // What went wrong goes with the button that answers it.
                UIA_FullDescriptionPropertyId => {
                    let refused = seen.items.iter().any(|item| item.id == Id::Main && !item.enabled);
                    let about = match item.id {
                        Id::Again => Id::Reason,
                        Id::Link if refused => Id::Line,
                        _ => return nothing(),
                    };
                    seen.items.iter().find(|item| item.id == about).map_or("", Item::name).into()
                }
                // The window's name for itself is a heading, once.
                UIA_HeadingLevelPropertyId if matches!(item.look, Look::Wordmark | Look::Title) => {
                    let level = if item.look == Look::Wordmark { HeadingLevel1 } else { HeadingLevel2 };
                    level.0.into()
                }
                _ => return nothing(),
            })
        })?
    }
    fn HostRawElementProvider(&self) -> Result<IRawElementProviderSimple> {
        nothing()
    }
}

impl IRawElementProviderFragment_Impl for Part_Impl {
    fn Navigate(&self, direction: NavigateDirection) -> Result<IRawElementProviderFragment> {
        if direction == NavigateDirection_Parent {
            return self.root.cast();
        }
        let next = self.item(|seen, _, place| {
            let place = match direction {
                NavigateDirection_NextSibling => Some(place + 1),
                NavigateDirection_PreviousSibling => place.checked_sub(1),
                _ => None,
            };
            place.and_then(|place| seen.items.get(place)).map(|item| item.id)
        })?;
        match next {
            Some(id) => Ok(Part { seen: self.seen.clone(), id, root: self.root.clone() }.into()),
            None => nothing(),
        }
    }
    fn GetRuntimeId(&self) -> Result<*mut SAFEARRAY> {
        let own = [UiaAppendRuntimeId as i32, self.id as i32 + 1];
        unsafe {
            let array = SafeArrayCreateVector(VT_I4, 0, own.len() as u32);
            for (place, part) in own.iter().enumerate() {
                SafeArrayPutElement(array, &(place as i32), (&raw const *part).cast())?;
            }
            Ok(array)
        }
    }
    fn BoundingRectangle(&self) -> Result<UiaRect> {
        self.item(|seen, item, _| on_screen(seen, item.rect))
    }
    fn GetEmbeddedFragmentRoots(&self) -> Result<*mut SAFEARRAY> {
        nothing()
    }
    fn SetFocus(&self) -> Result<()> {
        self.tell(FOCUS)
    }
    fn FragmentRoot(&self) -> Result<IRawElementProviderFragmentRoot> {
        Ok(self.root.clone())
    }
}

impl IInvokeProvider_Impl for Part_Impl {
    fn Invoke(&self) -> Result<()> {
        if self.item(|_, item, _| item.enabled)? {
            self.tell(PRESS)
        } else {
            Err(windows_core::HRESULT(UIA_E_ELEMENTNOTENABLED as i32).into())
        }
    }
}

impl IRangeValueProvider_Impl for Part_Impl {
    fn SetValue(&self, _: f64) -> Result<()> {
        Err(windows_core::HRESULT(UIA_E_NOTSUPPORTED as i32).into())
    }
    fn Value(&self) -> Result<f64> {
        Ok(f64::from(look(&self.seen).percent))
    }
    fn IsReadOnly(&self) -> Result<BOOL> {
        Ok(true.into())
    }
    fn Maximum(&self) -> Result<f64> {
        Ok(100.0)
    }
    fn Minimum(&self) -> Result<f64> {
        Ok(0.0)
    }
    fn LargeChange(&self) -> Result<f64> {
        Ok(10.0)
    }
    fn SmallChange(&self) -> Result<f64> {
        Ok(1.0)
    }
}
