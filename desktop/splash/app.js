// The splash: asks the app to start, which opens Shelf in its main window and
// closes this one once Shelf is there. If Shelf cannot be reached, this says
// so, with Try again and Close.
const words = navigator.language.toLowerCase().startsWith('pt')
  ? {
      lang: 'pt-BR',
      opening: 'Abrindo o Save State',
      title: 'O Save State não respondeu',
      why: 'Confira a conexão com a internet e tente de novo.',
      again: 'Tentar de novo',
      close: 'Fechar',
    }
  : {
      lang: 'en',
      opening: 'Opening Save State',
      title: "Save State can't be reached",
      why: 'Check the internet connection, then try again.',
      again: 'Try again',
      close: 'Close',
    }

const { invoke } = window.__TAURI__.core
const working = document.getElementById('working')
const unreachable = document.getElementById('unreachable')
const again = document.getElementById('again')

document.documentElement.lang = words.lang
document.getElementById('status').textContent = words.opening
document.getElementById('title').textContent = words.title
document.getElementById('why').textContent = words.why
again.textContent = words.again
document.getElementById('close').textContent = words.close
document.getElementById('close').addEventListener('click', () => invoke('plugin:window|close'))

async function start() {
  // Try again goes away with the rest: the focus waits on the window's own part meanwhile.
  if (document.activeElement === again) document.getElementById('splash').focus()
  again.disabled = true
  unreachable.hidden = true
  working.hidden = false
  try {
    // Answers once Shelf is in the main window, which then closes this one.
    await invoke('start')
  } catch {
    working.hidden = true
    unreachable.hidden = false
    again.disabled = false
    again.focus()
  }
}

again.addEventListener('click', start)
start()
