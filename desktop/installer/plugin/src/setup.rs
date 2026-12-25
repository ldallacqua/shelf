//! What this run of the installer is: which version it brings, which is here already, where it goes,
//! and whether that folder will do.

use std::cmp::Ordering;
use std::fs;
use std::path::{Component, Path, PathBuf};

use crate::words::Words;

/// The app's name, which its folder has too.
pub const NAME: &str = "Save State";

/// What pressing the main button does.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Offer {
    /// Nothing is here yet.
    Install,
    /// An older one is.
    Update,
    /// This very version is: it opens, or is installed again.
    Same,
    /// A newer one is, which is never replaced by an older one.
    Newer,
}

/// What is being done, once it is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Doing {
    Installing,
    Updating,
    Reinstalling,
}

pub struct Setup {
    pub words: &'static Words,
    pub version: String,
    pub installed: Option<String>,
    pub folder: PathBuf,
    /// Whether the app is open now.
    pub open: bool,
    /// What the app takes on the disk, in bytes.
    pub needs: u64,
}

impl Setup {
    pub fn offer(&self) -> Offer {
        match self.installed.as_deref().map(|installed| compare(installed, &self.version)) {
            None => Offer::Install,
            Some(Ordering::Less) => Offer::Update,
            Some(Ordering::Equal) => Offer::Same,
            Some(Ordering::Greater) => Offer::Newer,
        }
    }

    pub fn doing(&self) -> Doing {
        match self.offer() {
            Offer::Install => Doing::Installing,
            Offer::Update => Doing::Updating,
            Offer::Same | Offer::Newer => Doing::Reinstalling,
        }
    }
}

/// Which version is the older, number by number. One that can't be read is the oldest.
pub fn compare(a: &str, b: &str) -> Ordering {
    let numbers = |version: &str| -> Vec<u64> {
        let core = version.split(['-', '+']).next().unwrap_or_default();
        core.split('.').map(|part| part.trim().parse().unwrap_or(0)).collect()
    };
    let (mut left, mut right) = (numbers(a), numbers(b));
    let length = left.len().max(right.len());
    left.resize(length, 0);
    right.resize(length, 0);
    // Of two alike, one with a suffix (0.20.0-beta) came before.
    left.cmp(&right).then_with(|| b.contains('-').cmp(&a.contains('-')))
}

/// Why a folder can't be installed to.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Refused {
    /// It is Windows' or every account's, and needs an administrator.
    Admin(PathBuf),
    CannotWrite(PathBuf),
    /// The drive's letter.
    NoSpace(String),
}

/// The app's folder inside the one chosen: `Save State`, unless the one chosen has that name, or
/// is a folder with nothing in it, which was made for it.
pub fn inside(chosen: &Path) -> PathBuf {
    let named = chosen.file_name().is_some_and(|name| name.eq_ignore_ascii_case(NAME));
    let root = chosen.parent().is_none();
    let empty = !root && fs::read_dir(chosen).is_ok_and(|mut entries| entries.next().is_none());
    if named || empty { chosen.to_path_buf() } else { chosen.join(NAME) }
}

/// Whether the app can be installed in `folder`, which may not be there yet. `chosen` is the folder
/// the person knows, which the answer names.
pub fn check(folder: &Path, chosen: &Path, needs: u64) -> Result<(), Refused> {
    if admins_only(folder) {
        return Err(Refused::Admin(chosen.to_path_buf()));
    }
    let existing = nearest(folder).ok_or_else(|| Refused::CannotWrite(chosen.to_path_buf()))?;
    let probe = existing.join(format!("save-state-{}.tmp", std::process::id()));
    let written = fs::write(&probe, b"Save State");
    let _ = fs::remove_file(&probe);
    if written.is_err() {
        return Err(Refused::CannotWrite(chosen.to_path_buf()));
    }
    match free_space(existing) {
        Some(free) if free < needs => Err(Refused::NoSpace(drive(folder))),
        _ => Ok(()),
    }
}

/// The closest folder above `folder`, itself included, that is there.
fn nearest(folder: &Path) -> Option<&Path> {
    folder.ancestors().find(|path| path.is_dir())
}

/// Whether the folder is one of Windows' own, by its path: this installer has no administrator's
/// rights, and even run with them, the app then couldn't update itself there.
fn admins_only(folder: &Path) -> bool {
    ["ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "SystemRoot"]
        .iter()
        .filter_map(std::env::var_os)
        .any(|root| under(folder, Path::new(&root)))
}

fn under(folder: &Path, root: &Path) -> bool {
    let mut parts = folder.components();
    root.components().all(|part| {
        parts.next().is_some_and(|own| own.as_os_str().eq_ignore_ascii_case(part.as_os_str()))
    })
}

fn drive(folder: &Path) -> String {
    match folder.components().next() {
        Some(Component::Prefix(prefix)) => {
            prefix.as_os_str().to_string_lossy().trim_end_matches(':').to_owned()
        }
        _ => folder.display().to_string(),
    }
}

#[cfg(windows)]
fn free_space(folder: &Path) -> Option<u64> {
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    use windows_core::HSTRING;
    let mut free = 0;
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(folder), Some(&mut free), None, None) }.ok()?;
    Some(free)
}

#[cfg(not(windows))]
fn free_space(_: &Path) -> Option<u64> {
    None
}

/// `path` on one line: its middle folders give way to `…` until it `fits`, then its start.
pub fn shorten(path: &str, fits: impl Fn(&str) -> bool) -> String {
    if fits(path) {
        return path.to_owned();
    }
    let parts: Vec<&str> = path.split('\\').collect();
    // From the most kept to the least: the first two and as many of the last as go.
    for first in [2, 1] {
        for last in (1..parts.len().saturating_sub(first)).rev() {
            let short =
                format!("{}\\…\\{}", parts[..first].join("\\"), parts[parts.len() - last..].join("\\"));
            if fits(&short) {
                return short;
            }
        }
    }
    // One long name: its end, which is what tells it from others.
    let letters: Vec<char> = path.chars().collect();
    (1..letters.len())
        .map(|cut| format!("…{}", letters[cut..].iter().collect::<String>()))
        .find(|short| fits(short))
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temporary(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("save-state-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).unwrap();
        folder
    }

    #[test]
    fn versions_compare_by_their_numbers() {
        assert_eq!(compare("0.9.0", "0.10.0"), Ordering::Less);
        assert_eq!(compare("0.20.0", "0.20.0"), Ordering::Equal);
        assert_eq!(compare("1.0", "1.0.0"), Ordering::Equal);
        assert_eq!(compare("0.21.0", "0.20.9"), Ordering::Greater);
        assert_eq!(compare("0.20.0-beta", "0.20.0"), Ordering::Less);
        assert_eq!(compare("", "0.20.0"), Ordering::Less);
    }

    #[test]
    fn it_goes_in_a_folder_of_its_own() {
        let games = temporary("games");
        // Empty: made for it.
        assert_eq!(inside(&games), games);
        fs::write(games.join("a.txt"), "a").unwrap();
        assert_eq!(inside(&games), games.join("Save State"));
        // One of its own already, whatever else is in it.
        let own = games.join("save state");
        fs::create_dir_all(&own).unwrap();
        fs::write(own.join("a.txt"), "a").unwrap();
        assert_eq!(inside(&own), own);
        fs::remove_dir_all(&games).unwrap();
    }

    #[test]
    fn a_folder_that_will_not_do_says_why() {
        let games = temporary("refused");
        assert_eq!(check(&games.join("Save State"), &games, 1), Ok(()));
        assert!(!games.join("Save State").exists(), "checking makes nothing");
        assert_eq!(fs::read_dir(&games).unwrap().count(), 0, "nor leaves anything");
        #[cfg(windows)]
        {
            assert!(matches!(check(&games, &games, u64::MAX), Err(Refused::NoSpace(_))));
            let files = PathBuf::from(std::env::var_os("ProgramFiles").unwrap());
            assert_eq!(check(&files.join("Save State"), &files, 1), Err(Refused::Admin(files)));
            let nowhere = PathBuf::from("1:\\Games");
            assert_eq!(check(&nowhere, &nowhere, 1), Err(Refused::CannotWrite(nowhere)));
        }
        fs::remove_dir_all(&games).unwrap();
    }

    #[test]
    fn a_folder_beside_program_files_is_not_in_it() {
        assert!(under(Path::new("c:\\program files\\Save State"), Path::new("C:\\Program Files")));
        assert!(!under(Path::new("C:\\Program Files Mine"), Path::new("C:\\Program Files")));
    }

    #[test]
    fn a_long_path_loses_its_middle() {
        let path = "C:\\Users\\Someone\\AppData\\Local\\Save State";
        let within = |most: usize| move |text: &str| text.chars().count() <= most;
        assert_eq!(shorten(path, within(80)), path);
        assert_eq!(shorten(path, within(30)), "C:\\Users\\…\\Local\\Save State");
        assert_eq!(shorten(path, within(16)), "C:\\…\\Save State");
        assert_eq!(shorten("C:\\averyveryverylongname", within(9)), "…longname");
    }
}
