import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Download, ExternalLink } from 'lucide-react';
import { CLEAN_PHP_SOURCE } from '../data/phpSource';

interface TermuxGuideProps {
  onDownloadPhp: () => void;
}

interface CommandBlockProps {
  command: string;
}

function CommandBlock({ command }: CommandBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5">
      <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-cyan-300">
        <code>{command}</code>
      </pre>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 cursor-pointer"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Copy
          </>
        )}
      </button>
    </div>
  );
}

export function TermuxGuide({ onDownloadPhp }: TermuxGuideProps) {
  const [username, setUsername] = useState('ratulxhasan');
  const [repository, setRepository] = useState('Findoriginal');
  const [showPhpSource, setShowPhpSource] = useState(false);
  const [copiedPhp, setCopiedPhp] = useState(false);

  const safeUser = username.trim() || 'ratulxhasan';
  const safeRepo = repository.trim() || 'Findoriginal';

  const handleCopyPhp = async () => {
    await navigator.clipboard.writeText(CLEAN_PHP_SOURCE);
    setCopiedPhp(true);
    setTimeout(() => setCopiedPhp(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Header & PHP Download */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-100 text-balance">
              GitHub to Termux PHP Localhost Setup Guide
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Run the standalone <span className="font-mono text-slate-300">index.php</span> extractor directly on Android via Termux and Chrome without any VPS.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDownloadPhp}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Download index.php
            </button>
            <button
              type="button"
              onClick={() => setShowPhpSource((prev) => !prev)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showPhpSource ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  Hide PHP Source
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  View PHP Source
                </>
              )}
            </button>
          </div>
        </div>

        {/* Repository Customizer */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-800 pt-4 sm:grid-cols-2">
          <div>
            <label htmlFor="gh-username" className="block text-xs font-medium text-slate-400">
              GitHub Username (updates Steps 03 &amp; 04)
            </label>
            <input
              id="gh-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="USERNAME"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="gh-repo" className="block text-xs font-medium text-slate-400">
              GitHub Repository Name
            </label>
            <input
              id="gh-repo"
              type="text"
              value={repository}
              onChange={(e) => setRepository(e.target.value)}
              placeholder="REPOSITORY"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        {showPhpSource && (
          <div className="mt-5 border-t border-slate-800 pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-xs text-slate-400">index.php (standalone PHP + HTML)</span>
              <button
                type="button"
                onClick={handleCopyPhp}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-slate-100 cursor-pointer"
              >
                {copiedPhp ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied PHP
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy PHP
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-80 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-300">
              {CLEAN_PHP_SOURCE}
            </pre>
          </div>
        )}
      </section>

      {/* 9-Step Setup Guide + Important Notes */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/70 lg:col-span-8">
          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">01. Termux Packages Install</h2>
            <p className="mt-1 text-sm text-slate-400">
              Update Termux packages and install Git, PHP, Nano, and cURL.
            </p>
            <CommandBlock command="pkg update -y && pkg upgrade -y" />
            <CommandBlock command="pkg install git php nano curl -y" />
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">02. Git ও PHP Check</h2>
            <p className="mt-1 text-sm text-slate-400">
              Verify that PHP and Git were installed properly.
            </p>
            <CommandBlock command={'php -v\ngit --version'} />
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">03. GitHub Repository Clone</h2>
            <p className="mt-1 text-sm text-slate-400">
              নিজের GitHub Repository URL বসাতে হবে।
            </p>
            <CommandBlock command={`git clone https://github.com/${safeUser}/${safeRepo}.git`} />
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">04. Repository Folder Open</h2>
            <p className="mt-1 text-sm text-slate-400">
              Enter the cloned folder and list its contents.
            </p>
            <CommandBlock command={`cd ${safeRepo}\nls -la`} />
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">05. PHP Files Find</h2>
            <p className="mt-1 text-sm text-slate-400">
              Entry File সাধারণত <span className="font-mono text-slate-200">&quot;index.php&quot;</span> অথবা{' '}
              <span className="font-mono text-slate-200">&quot;public/index.php&quot;</span> হতে পারে।
            </p>
            <CommandBlock command='find . -maxdepth 3 -name "*.php"' />
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">06. PHP Localhost Start</h2>
            <div className="mt-2 space-y-3">
              <div>
                <p className="text-xs font-medium text-slate-300">
                  Root Folder-এ index.php থাকলে:
                </p>
                <CommandBlock command="php -S 127.0.0.1:8080" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-300">
                  Public Folder-এ index.php থাকলে:
                </p>
                <CommandBlock command="php -S 127.0.0.1:8080 -t public" />
              </div>
            </div>
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">07. Chrome Browser Open</h2>
            <p className="mt-1 text-sm text-slate-400">
              Open this local address in Android Chrome while Termux stays running.
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5">
              <span className="font-mono text-xs text-cyan-300">http://127.0.0.1:8080</span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <ExternalLink className="h-3.5 w-3.5" />
                Localhost URL
              </span>
            </div>
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">08. Server Stop</h2>
            <p className="mt-1 text-sm text-slate-400">
              Termux-এ <span className="font-mono text-slate-200">CTRL + C</span> চাপতে হবে।
            </p>
          </div>

          <div className="p-5">
            <h2 className="text-base font-semibold text-slate-100">09. GitHub Code Update</h2>
            <p className="mt-1 text-sm text-slate-400">
              Pull the latest changes, তারপর আবার PHP Server চালু করতে হবে।
            </p>
            <CommandBlock command="git pull" />
          </div>
        </section>

        {/* Important Notes Sidebar */}
        <aside className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-4">
          <h2 className="text-base font-semibold text-slate-100">Important Notes</h2>
          <ol className="mt-4 space-y-3 border-t border-slate-800 pt-4 text-sm leading-relaxed text-slate-300">
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-slate-500 tabular-nums">01.</span>
              <span>Termux চালু রাখতে হবে।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-slate-500 tabular-nums">02.</span>
              <span>PHP Server চালু থাকলেই Localhost কাজ করবে।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-slate-500 tabular-nums">03.</span>
              <span>VPS প্রয়োজন নেই।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-slate-500 tabular-nums">04.</span>
              <span>Chrome ও Termux একই Android ফোনে চলবে।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-slate-500 tabular-nums">05.</span>
              <span>Composer Dependency থাকলে আলাদাভাবে Install করতে হবে।</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono text-xs text-amber-400 tabular-nums">06.</span>
              <span className="text-amber-200/90">
                অপরিচিত Repository-এর Code পরীক্ষা না করে চালানো উচিত নয়।
              </span>
            </li>
          </ol>
        </aside>
      </div>
    </div>
  );
}
