//! The window of Save State's installer. The installer itself is NSIS (`../installer.nsi`): it
//! copies the files, keeps the registry and retires an old Shelf. It has no window of its own that
//! could look like this, so it runs silent and calls this plugin, whose window asks, shows how far
//! the installation is, and says what went wrong (ADR 005, section 10).
#![cfg(windows)]

pub mod access;
pub mod app;
pub mod download;
pub mod letters;
pub mod motion;
pub mod nsis;
pub mod paint;
pub mod pen;
pub mod setup;
pub mod shelf;
pub mod view;
pub mod window;
pub mod words;
