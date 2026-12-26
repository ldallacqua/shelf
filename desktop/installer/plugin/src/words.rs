//! The window's words, in English and Portuguese. They are here and not in `messages/`, which only
//! the site's pages can load, and not in the installer's script, so every state can be drawn and
//! measured without an installer.

/// The words of one language. `{}` parts are filled in by `fill`.
pub struct Words {
    pub window: &'static str,
    pub descriptor: &'static str,
    pub install: &'static str,
    pub update: &'static str,
    pub open: &'static str,
    pub again: &'static str,
    pub close: &'static str,
    pub change: &'static str,
    pub reinstall: &'static str,
    pub goes_to: &'static str,
    pub picker: &'static str,
    pub footer: &'static str,
    /// The footer as Narrator reads it: a period in place of the middle dot.
    pub footer_spoken: &'static str,
    pub minimize: &'static str,
    pub pause: &'static str,
    pub resume: &'static str,
    pub cannot_write: &'static str,
    pub admin: &'static str,
    pub no_space: &'static str,
    pub same: &'static str,
    pub older: &'static str,
    pub newer: &'static str,
    pub will_close_to_update: &'static str,
    pub will_close_to_reinstall: &'static str,
    pub installing: &'static str,
    pub updating: &'static str,
    pub reinstalling: &'static str,
    pub opening: &'static str,
    pub downloading_webview: &'static str,
    pub installing_webview: &'static str,
    pub webview_note: &'static str,
    pub versions: &'static str,
    pub closing: &'static str,
    pub not_installed: &'static str,
    pub not_updated: &'static str,
    pub not_reinstalled: &'static str,
    pub because_download: &'static str,
    pub because_webview: &'static str,
    pub because_files: &'static str,
    pub because_open: &'static str,
    pub because_other: &'static str,
    pub get_webview: &'static str,
}

pub const ENGLISH: Words = Words {
    window: "Save State Setup",
    descriptor: "Your game library, on your PC",
    install: "Install",
    update: "Update",
    open: "Open Save State",
    again: "Try again",
    close: "Close",
    change: "Change folder",
    reinstall: "Reinstall",
    goes_to: "Installs to {path}",
    picker: "Choose where to install Save State. It goes in a Save State folder there.",
    footer: "Free · Starts with Windows, in the tray",
    footer_spoken: "Free. Starts with Windows, in the tray",
    minimize: "Minimize",
    pause: "Pause the animation",
    resume: "Resume the animation",
    cannot_write: "Save State can’t write to {path}. Choose another folder.",
    admin: "{path} needs administrator rights, and Save State installs without them. Choose a folder of your own.",
    no_space: "There isn’t enough free space on drive {drive}. Free some up, or choose another folder.",
    same: "Save State {installed} is already installed.",
    older: "Version {installed} is installed. This is {version}.",
    newer: "A newer version, {installed}, is already installed.",
    will_close_to_update: "Save State is open. Updating will close it.",
    will_close_to_reinstall: "Save State is open. Reinstalling will close it.",
    installing: "Installing Save State",
    updating: "Updating Save State",
    reinstalling: "Reinstalling Save State",
    opening: "Opening Save State",
    downloading_webview: "Downloading WebView2",
    installing_webview: "Installing WebView2",
    webview_note: "Save State needs Microsoft Edge WebView2, which most PCs already have. This can take a few minutes.",
    versions: "From version {installed} to {version}",
    closing: "Waiting for Save State to close.",
    not_installed: "Save State wasn’t installed",
    not_updated: "Save State wasn’t updated",
    not_reinstalled: "Save State wasn’t reinstalled",
    because_download: "It needs Microsoft Edge WebView2, which couldn’t be downloaded. Check the internet connection, then try again.",
    because_webview: "Microsoft Edge WebView2, which it needs, couldn’t be installed. Try again, or get it from Microsoft.",
    because_files: "Its files couldn’t be written to {path}. The drive may be full, or another program may be using them. Check, then try again.",
    because_open: "Save State is open and couldn’t be closed. Quit it from its icon in the tray, then try again.",
    because_other: "Something stopped the installation. Try again.",
    get_webview: "Get WebView2 from Microsoft",
};

pub const PORTUGUESE: Words = Words {
    window: "Instalação do Save State",
    descriptor: "Sua biblioteca de jogos, no seu PC",
    install: "Instalar",
    update: "Atualizar",
    open: "Abrir o Save State",
    again: "Tentar de novo",
    close: "Fechar",
    change: "Mudar a pasta",
    reinstall: "Reinstalar",
    goes_to: "Instala em {path}",
    picker: "Escolha onde instalar o Save State. Ele fica numa pasta Save State lá dentro.",
    footer: "De graça · Abre com o Windows, na bandeja",
    footer_spoken: "De graça. Abre com o Windows, na bandeja",
    minimize: "Minimizar",
    pause: "Pausar a animação",
    resume: "Retomar a animação",
    cannot_write: "O Save State não consegue gravar em {path}. Escolha outra pasta.",
    admin: "{path} exige permissão de administrador, e o Save State instala sem ela. Escolha uma pasta sua.",
    no_space: "Não há espaço livre suficiente no disco {drive}. Libere espaço ou escolha outra pasta.",
    same: "O Save State {installed} já está instalado.",
    older: "A versão {installed} está instalada. Esta é a {version}.",
    newer: "Uma versão mais nova, a {installed}, já está instalada.",
    will_close_to_update: "O app está aberto. Atualizar vai fechá-lo.",
    will_close_to_reinstall: "O app está aberto. Reinstalar vai fechá-lo.",
    installing: "Instalando o Save State",
    updating: "Atualizando o Save State",
    reinstalling: "Reinstalando o Save State",
    opening: "Abrindo o Save State",
    downloading_webview: "Baixando o WebView2",
    installing_webview: "Instalando o WebView2",
    webview_note: "O Save State precisa do Microsoft Edge WebView2, que a maioria dos PCs já tem. Isso pode levar alguns minutos.",
    versions: "Da versão {installed} para a {version}",
    closing: "Esperando o Save State fechar.",
    not_installed: "O Save State não foi instalado",
    not_updated: "O Save State não foi atualizado",
    not_reinstalled: "O Save State não foi reinstalado",
    because_download: "Ele precisa do Microsoft Edge WebView2, que não pôde ser baixado. Confira a conexão com a internet e tente de novo.",
    because_webview: "O Microsoft Edge WebView2, de que ele precisa, não pôde ser instalado. Tente de novo ou baixe direto da Microsoft.",
    because_files: "Os arquivos dele não puderam ser gravados em {path}. O disco pode estar cheio, ou outro programa pode estar usando os arquivos. Confira e tente de novo.",
    because_open: "O Save State está aberto e não pôde ser fechado. Saia pelo ícone dele na bandeja e tente de novo.",
    because_other: "Algo interrompeu a instalação. Tente de novo.",
    get_webview: "Baixar o WebView2 da Microsoft",
};

/// The words for a language of NSIS's, by Windows' number for it: Portuguese for 1046, English for
/// any other.
pub fn for_language(id: u32) -> &'static Words {
    if id == 1046 { &PORTUGUESE } else { &ENGLISH }
}

/// `text` with each `{name}` in it replaced.
pub fn fill(text: &str, values: &[(&str, &str)]) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(start) = rest.find('{') {
        let Some(length) = rest[start..].find('}') else { break };
        out.push_str(&rest[..start]);
        let name = &rest[start + 1..start + length];
        match values.iter().find(|(key, _)| *key == name) {
            Some((_, value)) => out.push_str(value),
            None => out.push_str(&rest[start..=start + length]),
        }
        rest = &rest[start + length + 1..];
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_part_is_filled_in_once() {
        // A folder named like a part is the folder's name, not a part.
        let line = fill("From {installed} to {version}", &[("installed", "{version}"), ("version", "2")]);
        assert_eq!(line, "From {version} to 2");
        assert_eq!(fill("{other} stays", &[]), "{other} stays");
    }

    #[test]
    fn any_language_but_portuguese_is_english() {
        assert_eq!(for_language(1046).install, "Instalar");
        assert_eq!(for_language(1033).install, "Install");
        assert_eq!(for_language(0).install, "Install");
    }
}
