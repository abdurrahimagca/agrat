import { mount } from 'svelte'
import '@fontsource-variable/geist'
import '@agrat/tokens/tokens.css'
import './app.css'
import App from './App.svelte'

export default mount(App, { target: document.getElementById('app')! })
import { renderAndroidPdf } from './lib/native'
Object.assign(window, { renderAndroidPdf })
