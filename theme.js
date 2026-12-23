// Light or dark, before the page draws
{let t;try{t=localStorage.getItem('tickets_theme')}catch(e){}document.documentElement.dataset.theme=/^(dark|light)$/.test(t)?t:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'}
