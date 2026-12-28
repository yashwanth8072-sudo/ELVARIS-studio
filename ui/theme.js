// Bright or dark: the last choice is put on the page before anything is drawn, so the window does not flash.
window.setTheme = (name) => { const dark = name === 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'bright'; document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#ffd60a'; try { localStorage.setItem('elvaris.theme', dark ? 'dark' : 'bright'); } catch { /* the settings remember it too */ } };
let last = ''; try { last = localStorage.getItem('elvaris.theme'); } catch { /* bright */ } window.setTheme(last);
