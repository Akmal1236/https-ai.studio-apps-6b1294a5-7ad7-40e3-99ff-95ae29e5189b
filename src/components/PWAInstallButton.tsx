import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types/studio';

interface Props {
  lang: Language;
}

export const PWAInstallButton: React.FC<Props> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{lang === 'bn' ? 'অ্যান্ড্রয়েড অ্যাপ' : 'Install App'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
        title={lang === 'bn' ? 'অ্যান্ড্রয়েড / ফোনে ইনস্টল করুন' : 'Install Android App'}
      >
        <Smartphone className="w-3.5 h-3.5 text-amber-400" />
        <span>{lang === 'bn' ? 'অ্যান্ড্রয়েড' : 'Android'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#15181e] border border-white/10 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-semibold text-white">
                  {lang === 'bn' ? 'অ্যান্ড্রয়েড অ্যাপ ইনস্টল ও APK' : 'Android App & APK Setup'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
              {isIOS ? (
                <div className="rounded-xl bg-[#1c2028] border border-white/10 p-3 space-y-1.5">
                  <p>1. Tap the <strong>Share</strong> icon in Safari.</p>
                  <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                </div>
              ) : lang === 'bn' ? (
                <>
                  <div className="rounded-xl bg-[#1c2028] border border-white/10 p-3 space-y-1.5">
                    <div className="text-xs font-semibold text-amber-400">
                      ১. সরাসরি অ্যান্ড্রয়েডে অফলাইন অ্যাপ ইনস্টল (WebAPK)
                    </div>
                    <p className="text-xs text-slate-300">
                      • ফোনের Chrome ব্রাউজারে অ্যাপটি খুলে উপরের মেনু (<strong>⋮</strong>) থেকে{' '}
                      <strong>Install app</strong> বা <strong>Add to Home screen</strong> দিন।
                    </p>
                    <p className="text-xs text-slate-400">
                      ইনস্টল হলে ফোনের অ্যাপ ড্রয়ারে আইকন যুক্ত হবে এবং ইন্টারনেট ছাড়াই পূর্ণ স্ক্রিনে চলবে।
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#1c2028] border border-white/10 p-3 space-y-2">
                    <div className="text-xs font-semibold text-amber-400">
                      ২. Play Store / সরাসরি APK ফাইল তৈরি
                    </div>
                    <p className="text-xs text-slate-300">
                      অ্যাপটি Deploy করার পর নিচের URL কপি করে <strong>pwabuilder.com</strong>-এ পেস্ট করলেই এক ক্লিকে{' '}
                      <strong>Android .apk / .aab</strong> ডাউনলোড করা যাবে।
                    </p>
                    {currentUrl && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={currentUrl}
                          className="flex-1 min-w-0 rounded-lg bg-[#12151b] border border-white/10 px-2.5 py-1.5 text-[11px] font-mono-num text-slate-300"
                        />
                        <button
                          type="button"
                          onClick={handleCopyUrl}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-xs font-medium text-white hover:bg-white/15 whitespace-nowrap shrink-0"
                        >
                          {copiedUrl ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>কপি হয়েছে</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>কপি</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-xl bg-[#1c2028] border border-white/10 p-3 space-y-1.5">
                    <div className="text-xs font-semibold text-amber-400">
                      1. Direct Offline Android Install (WebAPK)
                    </div>
                    <p className="text-xs text-slate-300">
                      Open in Chrome on Android, tap the menu (<strong>⋮</strong>), and choose{' '}
                      <strong>Install app</strong> to run offline full-screen from your app drawer.
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#1c2028] border border-white/10 p-3 space-y-2">
                    <div className="text-xs font-semibold text-amber-400">
                      2. Generate Android .APK / Play Store .AAB
                    </div>
                    <p className="text-xs text-slate-300">
                      Copy your deployed app URL and paste it into <strong>pwabuilder.com</strong> to package a signed Android APK/AAB bundle.
                    </p>
                    {currentUrl && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={currentUrl}
                          className="flex-1 min-w-0 rounded-lg bg-[#12151b] border border-white/10 px-2.5 py-1.5 text-[11px] font-mono-num text-slate-300"
                        />
                        <button
                          type="button"
                          onClick={handleCopyUrl}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-xs font-medium text-white hover:bg-white/15 whitespace-nowrap shrink-0"
                        >
                          {copiedUrl ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
