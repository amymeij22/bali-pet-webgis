import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALL_PROMPT_DELAY = 15000; // 15 seconds
const AUTO_CLOSE_DELAY = 6000; // 6 seconds (between 4-7 seconds range)

export default function InstallPrompt() {
  const { t } = useI18n();
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const autoCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    // Debug logging
    console.log('[PWA] Checking PWA capabilities...');

    // Check if already installed (standalone mode)
    const isStandaloneMode = window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone ||
      document.referrer.includes('android-app://');
    
    setIsStandalone(isStandaloneMode);
    console.log('[PWA] Standalone mode:', isStandaloneMode);

    if (isStandaloneMode) {
      localStorage.setItem('pwa-installed', 'true');
      setIsInstalled(true);
    } else {
      // Check local storage for installation state
      if (localStorage.getItem('pwa-installed') === 'true') {
        setIsInstalled(true);
      }

      // Check using navigator.getInstalledRelatedApps (Chromium browsers)
      if ('getInstalledRelatedApps' in navigator) {
        (navigator as any).getInstalledRelatedApps().then((relatedApps: any[]) => {
          console.log('[PWA] Related apps checked:', relatedApps);
          if (relatedApps && relatedApps.length > 0) {
            setIsInstalled(true);
            localStorage.setItem('pwa-installed', 'true');
          }
        }).catch((err: any) => {
          console.warn('[PWA] Error checking getInstalledRelatedApps:', err);
        });
      }
    }

    // Check if mobile
    const mobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    setIsMobile(mobile);
    console.log('[PWA] Is mobile:', mobile);

    // Check if iOS
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    setIsIOS(iOS);
    console.log('[PWA] Is iOS:', iOS);

    // Check if manifest is loaded
    const manifestLink = document.querySelector('link[rel="manifest"]');
    console.log('[PWA] Manifest link:', manifestLink ? 'Found' : 'Not found');

    // Check if service worker is registered
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        console.log('[PWA] Service Worker registered:', reg ? 'Yes' : 'No');
      });
    }

    // Listen for beforeinstallprompt event (Android/Chrome)
    const handleBeforeInstallPrompt = (e: Event) => {
      console.log('[PWA] beforeinstallprompt event fired!');
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      
      // Show prompt after 15 seconds (user sudah lihat konten)
      const timerId = setTimeout(() => {
        // Hanya tampilkan jika belum dalam standalone mode dan belum terinstall
        const alreadyInstalled = localStorage.getItem('pwa-installed') === 'true';
        if (!isStandaloneMode && !alreadyInstalled) {
          console.log('[PWA] Showing install prompt');
          setShowPrompt(true);
        }
      }, INSTALL_PROMPT_DELAY);
      showTimersRef.current.push(timerId);
    };

    // Listen to appinstalled event
    const handleAppInstalled = () => {
      console.log('[PWA] App installed event received');
      setIsInstalled(true);
      localStorage.setItem('pwa-installed', 'true');
      setShowPrompt(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // For mobile devices, show prompt even if beforeinstallprompt doesn't fire
    // (some browsers/devices don't fire this event immediately)
    if (mobile && !isStandaloneMode && !iOS) {
      // Check if user already dismissed (localStorage) or already installed
      const dismissed = localStorage.getItem('pwa-install-dismissed');
      const alreadyInstalled = localStorage.getItem('pwa-installed') === 'true';
      let shouldShow = !alreadyInstalled;

      if (dismissed) {
        const dismissedTime = parseInt(dismissed, 10);
        const daysSinceDismissed = (Date.now() - dismissedTime) / (1000 * 60 * 60 * 24);
        
        // Show again after 7 days
        if (daysSinceDismissed < 7) {
          shouldShow = false;
        }
      }

      // Show prompt for Android even without beforeinstallprompt event
      // (user can manually install via browser menu)
      if (shouldShow) {
        const timerId = setTimeout(() => {
          const checkInstalledAgain = localStorage.getItem('pwa-installed') === 'true';
          if (!checkInstalledAgain) {
            console.log('[PWA] Showing manual install prompt for mobile');
            setShowPrompt(true);
          }
        }, INSTALL_PROMPT_DELAY);
        showTimersRef.current.push(timerId);
      }
    }

    // For iOS, always show instructions after delay
    if (iOS && !isStandaloneMode) {
      const dismissed = localStorage.getItem('pwa-install-dismissed');
      const alreadyInstalled = localStorage.getItem('pwa-installed') === 'true';
      if (!dismissed && !alreadyInstalled) {
        const timerId = setTimeout(() => {
          const checkInstalledAgain = localStorage.getItem('pwa-installed') === 'true';
          if (!checkInstalledAgain) {
            console.log('[PWA] Showing iOS install prompt');
            setShowPrompt(true);
          }
        }, INSTALL_PROMPT_DELAY);
        showTimersRef.current.push(timerId);
      }
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      showTimersRef.current.forEach((id) => clearTimeout(id));
      showTimersRef.current = [];
    };
  }, []);

  const handleInstall = async () => {
    // Clear auto-close timer when user interacts
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }

    if (deferredPrompt) {
      // Show native install prompt (Android/Chrome)
      try {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;

        if (outcome === 'accepted') {
          console.log('[PWA] User accepted install prompt');
          setIsInstalled(true);
          localStorage.setItem('pwa-installed', 'true');
          setShowPrompt(false);
        } else {
          console.log('[PWA] User dismissed install prompt');
          localStorage.setItem('pwa-install-dismissed', Date.now().toString());
        }

        setDeferredPrompt(null);
        setShowPrompt(false);
      } catch (error) {
        console.error('[PWA] Install prompt error:', error);
        // Fallback to manual instructions
        showManualInstructions();
      }
    } else {
      // Manual install instructions
      showManualInstructions();
    }
  };

  const showManualInstructions = () => {
    const description = isIOS
      ? 'Tap Share (□↑) lalu pilih "Add to Home Screen" → "Add".'
      : isMobile
        ? 'Tap menu browser (⋮) lalu pilih "Install app" / "Add to Home screen".'
        : 'Klik ikon Install (➕) di address bar atau menu browser (⋮) → "Install Bali PET".';

    toast({
      title: t('pwa_install_title'),
      description,
    });
    setShowPrompt(false);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  const handleDismiss = () => {
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    setShowPrompt(false);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  // Auto-close after AUTO_CLOSE_DELAY (6 seconds) if not responded
  useEffect(() => {
    if (showPrompt) {
      autoCloseTimerRef.current = setTimeout(() => {
        console.log('[PWA] Auto-closing prompt after 6 seconds');
        handleDismiss();
      }, AUTO_CLOSE_DELAY);

      return () => {
        if (autoCloseTimerRef.current) {
          clearTimeout(autoCloseTimerRef.current);
        }
      };
    }
  }, [showPrompt]);

  // Don't show if already installed
  if (isStandalone || isInstalled) {
    return null;
  }

  return (
    <AnimatePresence>
      {showPrompt && (
        <motion.div
          initial={reduceMotion ? false : { y: 100, opacity: 0 }}
          animate={reduceMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 30 }}
          className="fixed bottom-4 left-4 right-4 z-[35] sm:left-auto sm:right-4 sm:w-96 pointer-events-auto"
        >
          <div className="glass-panel rounded-xl p-4 shadow-lg border border-border">
            {/* Header Row: Icon + Title */}
            <div className="flex items-center gap-2 mb-2">
              <Download className="w-4 h-4 text-primary flex-shrink-0" />
              <h3 className="text-sm font-semibold text-foreground">
                {t('pwa_install_title')}
              </h3>
            </div>
            
            {/* Content Description */}
            <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
              {deferredPrompt
                ? t('pwa_install_desc_default')
                : isIOS
                  ? t('pwa_install_desc_ios')
                  : t('pwa_install_desc_other')}
            </p>
            
            {/* Action Buttons */}
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={handleInstall}
                className="flex-1 text-xs h-8 font-semibold"
              >
                {deferredPrompt ? t('pwa_install_action_install') : t('pwa_install_action_how')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleDismiss}
                className="flex-1 text-xs h-8 font-semibold"
              >
                {t('close')}
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
