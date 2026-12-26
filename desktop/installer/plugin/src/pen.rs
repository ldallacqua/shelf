//! Direct2D, in the few words the drawing needs. Everything is given in pixels at 96 dots an inch:
//! the target's own scale makes them the screen's.

use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
use windows_core::{Interface, Result};
use windows_numerics::{Matrix3x2, Vector2};

use crate::motion::lerp;
use crate::view::Rect;

/// A color, each part from 0 to 1.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Color(pub f32, pub f32, pub f32);

/// `0xRRGGBB`, as the site's tokens are written.
pub const fn rgb(hex: u32) -> Color {
    Color(
        ((hex >> 16) & 255) as f32 / 255.0,
        ((hex >> 8) & 255) as f32 / 255.0,
        (hex & 255) as f32 / 255.0,
    )
}

impl Color {
    pub fn mix(self, other: Color, k: f32) -> Color {
        Color(lerp(self.0, other.0, k), lerp(self.1, other.1, k), lerp(self.2, other.2, k))
    }
    pub fn a(self, alpha: f32) -> D2D1_COLOR_F {
        D2D1_COLOR_F { r: self.0, g: self.1, b: self.2, a: alpha.clamp(0.0, 1.0) }
    }
}

pub fn at(x: f32, y: f32) -> Vector2 {
    Vector2 { X: x, Y: y }
}

pub fn area(rect: Rect) -> D2D_RECT_F {
    D2D_RECT_F { left: rect.x, top: rect.y, right: rect.x + rect.w, bottom: rect.y + rect.h }
}

pub fn bitmap_properties(dpi: f32) -> D2D1_BITMAP_PROPERTIES {
    D2D1_BITMAP_PROPERTIES {
        pixelFormat: D2D1_PIXEL_FORMAT {
            format: DXGI_FORMAT_B8G8R8A8_UNORM,
            alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED,
        },
        dpiX: dpi,
        dpiY: dpi,
    }
}

/// A target and what draws on it.
pub struct Pen {
    pub target: ID2D1RenderTarget,
    context: ID2D1DeviceContext,
    pub factory: ID2D1Factory1,
    /// The one brush of plain colors, set to each as it is needed.
    solid: ID2D1SolidColorBrush,
}

impl Pen {
    pub fn new(factory: &ID2D1Factory1, target: ID2D1RenderTarget) -> Result<Self> {
        let context: ID2D1DeviceContext = target.cast()?;
        let solid = unsafe { target.CreateSolidColorBrush(&rgb(0).a(1.0), None)? };
        Ok(Self { target, context, factory: factory.clone(), solid })
    }

    pub fn dpi(&self) -> f32 {
        let (mut x, mut y) = (96.0, 96.0);
        unsafe { self.target.GetDpi(&mut x, &mut y) };
        x
    }

    /// Light is added to what is there, rather than laid over it.
    pub fn adding(&self, on: bool) {
        let blend = if on { D2D1_PRIMITIVE_BLEND_ADD } else { D2D1_PRIMITIVE_BLEND_SOURCE_OVER };
        unsafe { self.context.SetPrimitiveBlend(blend) };
    }

    pub fn solid(&self, color: D2D1_COLOR_F) -> &ID2D1SolidColorBrush {
        unsafe { self.solid.SetColor(&color) };
        &self.solid
    }

    pub fn fill(&self, rect: Rect, color: D2D1_COLOR_F) {
        unsafe { self.target.FillRectangle(&area(rect), self.solid(color)) };
    }

    pub fn fill_with(&self, rect: Rect, brush: &ID2D1Brush) {
        unsafe { self.target.FillRectangle(&area(rect), brush) };
    }

    pub fn round(&self, rect: Rect, radius: f32, color: D2D1_COLOR_F) {
        let shape = D2D1_ROUNDED_RECT { rect: area(rect), radiusX: radius, radiusY: radius };
        unsafe { self.target.FillRoundedRectangle(&shape, self.solid(color)) };
    }

    /// A line drawn inside the edge of `rect`.
    pub fn outline(&self, rect: Rect, radius: f32, width: f32, color: D2D1_COLOR_F) {
        let half = width / 2.0;
        let inner = Rect::new(rect.x + half, rect.y + half, rect.w - width, rect.h - width);
        let radius = (radius - half).max(0.0);
        let shape = D2D1_ROUNDED_RECT { rect: area(inner), radiusX: radius, radiusY: radius };
        unsafe { self.target.DrawRoundedRectangle(&shape, self.solid(color), width, None) };
    }

    pub fn circle(&self, x: f32, y: f32, radius: f32, color: D2D1_COLOR_F) {
        let shape = D2D1_ELLIPSE { point: at(x, y), radiusX: radius, radiusY: radius };
        unsafe { self.target.FillEllipse(&shape, self.solid(color)) };
    }

    pub fn line(&self, from: (f32, f32), to: (f32, f32), width: f32, color: D2D1_COLOR_F) {
        let round = D2D1_STROKE_STYLE_PROPERTIES {
            startCap: D2D1_CAP_STYLE_ROUND,
            endCap: D2D1_CAP_STYLE_ROUND,
            lineJoin: D2D1_LINE_JOIN_ROUND,
            ..Default::default()
        };
        unsafe {
            let plain: Result<ID2D1Factory> = self.factory.cast();
            let style = plain.and_then(|factory| factory.CreateStrokeStyle(&round, None)).ok();
            self.target.DrawLine(
                at(from.0, from.1),
                at(to.0, to.1),
                self.solid(color),
                width,
                style.as_ref(),
            );
        }
    }

    fn stops(&self, stops: &[(f32, D2D1_COLOR_F)]) -> Result<ID2D1GradientStopCollection> {
        let stops: Vec<_> = stops
            .iter()
            .map(|&(position, color)| D2D1_GRADIENT_STOP { position, color })
            .collect();
        unsafe {
            self.target.CreateGradientStopCollection(&stops, D2D1_GAMMA_2_2, D2D1_EXTEND_MODE_CLAMP)
        }
    }

    pub fn linear(
        &self,
        from: (f32, f32),
        to: (f32, f32),
        stops: &[(f32, D2D1_COLOR_F)],
    ) -> Result<ID2D1Brush> {
        let line = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
            startPoint: at(from.0, from.1),
            endPoint: at(to.0, to.1),
        };
        unsafe { self.target.CreateLinearGradientBrush(&line, None, &self.stops(stops)?)?.cast() }
    }

    /// From a circle of `inner` to one of `outer`, around one point, as a canvas draws it.
    pub fn radial(
        &self,
        center: (f32, f32),
        inner: f32,
        outer: f32,
        stops: &[(f32, D2D1_COLOR_F)],
    ) -> Result<ID2D1Brush> {
        let stops: Vec<_> =
            stops.iter().map(|&(k, color)| (lerp(inner, outer, k) / outer, color)).collect();
        let circle = D2D1_RADIAL_GRADIENT_BRUSH_PROPERTIES {
            center: at(center.0, center.1),
            gradientOriginOffset: at(0.0, 0.0),
            radiusX: outer,
            radiusY: outer,
        };
        unsafe { self.target.CreateRadialGradientBrush(&circle, None, &self.stops(&stops)?)?.cast() }
    }

    pub fn shape(&self, draw: impl FnOnce(&ID2D1GeometrySink)) -> Result<ID2D1Geometry> {
        unsafe {
            let plain: ID2D1Factory = self.factory.cast()?;
            let path = plain.CreatePathGeometry()?;
            let sink = path.Open()?;
            sink.SetFillMode(D2D1_FILL_MODE_WINDING);
            draw(&sink);
            sink.Close()?;
            path.cast()
        }
    }

    pub fn polygon(&self, points: &[(f32, f32)], color: D2D1_COLOR_F) -> Result<()> {
        let shape = self.shape(|sink| unsafe {
            sink.BeginFigure(at(points[0].0, points[0].1), D2D1_FIGURE_BEGIN_FILLED);
            for &(x, y) in &points[1..] {
                sink.AddLine(at(x, y));
            }
            sink.EndFigure(D2D1_FIGURE_END_CLOSED);
        })?;
        unsafe { self.target.FillGeometry(&shape, self.solid(color), None) };
        Ok(())
    }

    pub fn fill_shape(&self, shape: &ID2D1Geometry, brush: &ID2D1Brush) {
        unsafe { self.target.FillGeometry(shape, brush, None) };
    }

    pub fn image(&self, image: &ID2D1Bitmap, to: Rect, opacity: f32) {
        if opacity <= 0.0 {
            return;
        }
        unsafe {
            self.target.DrawBitmap(
                image,
                Some(&area(to)),
                opacity.min(1.0),
                D2D1_BITMAP_INTERPOLATION_MODE_LINEAR,
                None,
            )
        };
    }

    /// `brush` through a mask: as much of it as the mask is solid.
    pub fn through(&self, mask: &ID2D1Bitmap, brush: &ID2D1Brush, to: Rect) {
        unsafe {
            let mode = self.target.GetAntialiasMode();
            self.target.SetAntialiasMode(D2D1_ANTIALIAS_MODE_ALIASED);
            self.target.FillOpacityMask(
                mask,
                brush,
                D2D1_OPACITY_MASK_CONTENT_GRAPHICS,
                Some(&area(to)),
                None,
            );
            self.target.SetAntialiasMode(mode);
        }
    }

    /// What `draw` draws moves, turns and grows by `matrix`, over what is already so.
    pub fn moved(&self, matrix: Matrix3x2, draw: impl FnOnce()) {
        let mut before = Matrix3x2::identity();
        unsafe {
            self.target.GetTransform(&mut before);
            self.target.SetTransform(&(matrix * before));
            draw();
            self.target.SetTransform(&before);
        }
    }

    pub fn clipped(&self, rect: Rect, draw: impl FnOnce()) {
        unsafe {
            self.target.PushAxisAlignedClip(&area(rect), D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
            draw();
            self.target.PopAxisAlignedClip();
        }
    }

    pub fn clipped_round(&self, rect: Rect, radius: f32, draw: impl FnOnce()) -> Result<()> {
        unsafe {
            let plain: ID2D1Factory = self.factory.cast()?;
            let shape = plain.CreateRoundedRectangleGeometry(&D2D1_ROUNDED_RECT {
                rect: area(rect),
                radiusX: radius,
                radiusY: radius,
            })?;
            let layer = self.target.CreateLayer(None)?;
            let inside = D2D1_LAYER_PARAMETERS {
                contentBounds: area(rect),
                geometricMask: std::mem::ManuallyDrop::new(Some(shape.cast()?)),
                maskAntialiasMode: D2D1_ANTIALIAS_MODE_PER_PRIMITIVE,
                maskTransform: Matrix3x2::identity(),
                opacity: 1.0,
                opacityBrush: std::mem::ManuallyDrop::new(None),
                layerOptions: D2D1_LAYER_OPTIONS_NONE,
            };
            self.target.PushLayer(&inside, &layer);
            draw();
            self.target.PopLayer();
            drop(std::mem::ManuallyDrop::into_inner(inside.geometricMask));
        }
        Ok(())
    }

    /// An image of its own, drawn once and used many times.
    pub fn picture(&self, w: f32, h: f32, draw: impl FnOnce(&Pen) -> Result<()>) -> Result<ID2D1Bitmap> {
        let scale = self.dpi() / 96.0;
        let size = D2D_SIZE_F { width: w, height: h };
        let pixels = D2D_SIZE_U { width: (w * scale).ceil() as u32, height: (h * scale).ceil() as u32 };
        unsafe {
            let target = self.target.CreateCompatibleRenderTarget(
                Some(&size),
                Some(&pixels),
                None,
                D2D1_COMPATIBLE_RENDER_TARGET_OPTIONS_NONE,
            )?;
            let pen = Pen::new(&self.factory, target.cast()?)?;
            pen.target.BeginDraw();
            pen.target.Clear(Some(&rgb(0).a(0.0)));
            let drawn = draw(&pen);
            pen.target.EndDraw(None, None)?;
            drawn?;
            target.GetBitmap()
        }
    }

    /// An image worked out a pixel at a time, at the screen's own size: `(x, y)` in, a color and how
    /// solid it is out.
    pub fn pixels(
        &self,
        w: f32,
        h: f32,
        color: impl Fn(f32, f32) -> (Color, f32),
    ) -> Result<ID2D1Bitmap> {
        let scale = self.dpi() / 96.0;
        let (width, height) = ((w * scale).round().max(1.0) as u32, (h * scale).round().max(1.0) as u32);
        let mut data = Vec::with_capacity((width * height * 4) as usize);
        for y in 0..height {
            for x in 0..width {
                let (Color(r, g, b), a) =
                    color((x as f32 + 0.5) / width as f32 * w, (y as f32 + 0.5) / height as f32 * h);
                let a = a.clamp(0.0, 1.0);
                data.extend([b, g, r].map(|part| (part * a * 255.0 + 0.5) as u8));
                data.push((a * 255.0 + 0.5) as u8);
            }
        }
        self.bitmap(width, height, &data, self.dpi())
    }

    pub fn bitmap(&self, width: u32, height: u32, data: &[u8], dpi: f32) -> Result<ID2D1Bitmap> {
        unsafe {
            self.target.CreateBitmap(
                D2D_SIZE_U { width, height },
                Some(data.as_ptr().cast()),
                width * 4,
                &bitmap_properties(dpi),
            )
        }
    }
}
