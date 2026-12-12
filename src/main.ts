import './styles/fonts.css';
import './styles/base.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { setRecognizer } from './lib/chorddetect';
import { btcLabels, btcAvailable } from './lib/btc';

// Les accords sont reconnus par le modèle d'IA BTC, dans un worker (téléchargé à la première analyse).
if (btcAvailable()) setRecognizer(btcLabels);

const app = mount(App, { target: document.getElementById('app')! });
export default app;
