import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { updateMeta } from './db/db';
import './ui/styles.css';

// Ask iOS not to clear the app's data under storage pressure.
void navigator.storage?.persist?.().then((granted) => updateMeta({ persistedStorage: granted }));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
