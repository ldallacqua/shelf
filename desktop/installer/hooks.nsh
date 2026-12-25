; Included by the template near its start. Where the installer's window is: the plugin that Tauri's
; `beforeBundleCommand` builds (tauri.conf.json), for the 32 bits NSIS runs in.
!addplugindir /x86-unicode "${__FILEDIR__}\plugin\target\i686-pc-windows-msvc\release"
