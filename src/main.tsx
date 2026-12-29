import './styles/base.css';
import './styles/app.css';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { boot } from './app/boot';

const root = createRoot(document.getElementById('root')!);

void boot()
  .catch((e) => console.error(e))
  .then(() => root.render(<App />));
