import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import { registerServiceWorker } from './pwa';
import { initSpeech } from './speech';
import './styles.css';

initSpeech();

const app = createApp(App);
app.use(createPinia());
app.use(router);
registerServiceWorker();
app.mount('#app');
