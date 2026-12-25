//! Fetching Microsoft's WebView2 installer, with how far it is, through Windows' own connection
//! settings.

use std::ffi::c_void;
use std::fs;
use std::io::Write;
use std::path::Path;

use windows::Win32::Networking::WinInet::*;
use windows_core::{HSTRING, PCWSTR, w};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Fetched {
    Whole,
    Failed,
    /// Called off.
    Stopped,
}

struct Internet(*mut c_void);
impl Internet {
    fn some(handle: *mut c_void) -> Option<Self> {
        (!handle.is_null()).then_some(Self(handle))
    }
    fn number(&self, what: u32) -> Option<u32> {
        let (mut value, mut size) = (0u32, 4u32);
        unsafe {
            HttpQueryInfoW(
                self.0,
                what | HTTP_QUERY_FLAG_NUMBER,
                Some((&raw mut value).cast()),
                &mut size,
                None,
            )
            .ok()?;
        }
        Some(value)
    }
}
impl Drop for Internet {
    fn drop(&mut self) {
        let _ = unsafe { InternetCloseHandle(self.0) };
    }
}

/// Fetches `url` to `file`. `far` hears how far it is, from 0 to 1, and answers whether to go on.
/// What isn't whole is not left behind.
pub fn fetch(url: &str, file: &Path, far: impl FnMut(f32) -> bool) -> Fetched {
    let fetched = fetch_to(url, file, far).unwrap_or(Fetched::Failed);
    if fetched != Fetched::Whole {
        let _ = fs::remove_file(file);
    }
    fetched
}

fn fetch_to(url: &str, file: &Path, mut far: impl FnMut(f32) -> bool) -> Option<Fetched> {
    unsafe {
        let session = Internet::some(InternetOpenW(
            w!("Setup"),
            INTERNET_OPEN_TYPE_PRECONFIG.0,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        ))?;
        // A connection that stops answering is a failure the person can act on, not a wait.
        let patience = 30_000u32;
        for option in [INTERNET_OPTION_CONNECT_TIMEOUT, INTERNET_OPTION_RECEIVE_TIMEOUT] {
            let _ = InternetSetOptionW(Some(session.0), option, Some((&raw const patience).cast()), 4);
        }
        let flags = INTERNET_FLAG_NO_CACHE_WRITE | INTERNET_FLAG_RELOAD | INTERNET_FLAG_NO_UI;
        let answer =
            Internet::some(InternetOpenUrlW(session.0, &HSTRING::from(url), None, flags, None))?;
        if answer.number(HTTP_QUERY_STATUS_CODE)? != 200 {
            return None;
        }
        let length = answer.number(HTTP_QUERY_CONTENT_LENGTH);
        let mut out = fs::File::create(file).ok()?;
        let mut piece = vec![0u8; 64 * 1024];
        let mut had = 0u64;
        loop {
            let mut read = 0;
            InternetReadFile(answer.0, piece.as_mut_ptr().cast(), piece.len() as u32, &mut read).ok()?;
            if read == 0 {
                break;
            }
            out.write_all(&piece[..read as usize]).ok()?;
            had += u64::from(read);
            let k = length.map_or(0.0, |length| (had as f32 / length.max(1) as f32).min(1.0));
            if !far(k) {
                return Some(Fetched::Stopped);
            }
        }
        // A connection cut short ends as a whole one does; only the length tells.
        if length.is_some_and(|length| u64::from(length) != had) || had == 0 {
            return None;
        }
        out.flush().ok()?;
        Some(Fetched::Whole)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    use std::net::TcpListener;

    /// A server that answers once with `answer`.
    fn serve(answer: Vec<u8>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/setup.exe", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let _ = stream.read(&mut [0; 4096]);
            let _ = stream.write_all(&answer);
        });
        url
    }

    fn answer(status: &str, length: usize, body: &[u8]) -> Vec<u8> {
        let head = format!("HTTP/1.1 {status}\r\nContent-Length: {length}\r\nConnection: close\r\n\r\n");
        [head.as_bytes(), body].concat()
    }

    fn file(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!("save-state-{name}-{}", std::process::id()))
    }

    #[test]
    fn a_file_arrives_whole() {
        let (body, file) = (vec![7u8; 200_000], file("whole"));
        let mut last = 0.0;
        let fetched = fetch(&serve(answer("200 OK", body.len(), &body)), &file, |k| {
            last = k;
            true
        });
        assert_eq!((fetched, last), (Fetched::Whole, 1.0));
        assert_eq!(fs::read(&file).unwrap(), body);
        fs::remove_file(&file).unwrap();
    }

    #[test]
    fn what_is_not_whole_is_not_kept() {
        let body = vec![7u8; 100_000];
        for (name, answer, on, expected) in [
            ("missing", answer("404 Not Found", 3, b"no\n"), true, Fetched::Failed),
            ("cut", answer("200 OK", body.len() * 2, &body), true, Fetched::Failed),
            ("stopped", answer("200 OK", body.len(), &body), false, Fetched::Stopped),
        ] {
            let file = file(name);
            assert_eq!(fetch(&serve(answer), &file, |_| on), expected, "{name}");
            assert!(!file.exists(), "{name}");
        }
    }
}
