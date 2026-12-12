import {createRoot} from 'react-dom/client';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <main className="min-h-screen grid place-items-center bg-slate-950 p-6 text-slate-200">
    <section className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-7">
      <h1 className="text-xl font-semibold text-slate-50">FindOriginal</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">
        FindOriginal runs as a standalone Termux &amp; Linux binary CLI. Install and run directly in Termux:
      </p>
      <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-xs text-cyan-300">
        bash install.sh &amp;&amp; ./findoriginal
      </pre>
      <div className="mt-4 flex flex-wrap gap-4 text-xs text-cyan-400">
        <a href="https://github.com/ratulxhasan/Findoriginal" target="_blank" rel="noreferrer" className="hover:underline">
          GitHub Repo
        </a>
        <a href="https://rebornlive.pages.dev" target="_blank" rel="noreferrer" className="hover:underline">
          rebornlive.pages.dev
        </a>
        <a href="https://t.me/allonebd" target="_blank" rel="noreferrer" className="hover:underline">
          @allonebd
        </a>
        <a href="https://t.me/itsmeratul" target="_blank" rel="noreferrer" className="hover:underline">
          @itsmeratul
        </a>
      </div>
    </section>
  </main>
);
