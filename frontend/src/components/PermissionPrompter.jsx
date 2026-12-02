import { useState, useEffect, useRef, useId } from 'react';
import { MapPinIcon, BellAlertIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { lockBodyScroll } from '../utils/modalScrollLock';

const PermissionPrompter = () => {
  const [showPrompt, setShowPrompt] = useState(false);
  const [step, setStep] = useState(0); // 0: init, 1: asking, 2: done
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    // Check if we already prompted the user
    const hasPrompted = localStorage.getItem('hasPromptedPermissions');
    if (!hasPrompted) {
      // Show prompt after a tiny delay so it doesn't fight with splash screen
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (!showPrompt) return;
    const dialog = dialogRef.current;
    // The native top layer sits above fixed pages and makes the background inert.
    dialog.showModal();
    const unlock = lockBodyScroll();
    return () => {
      dialog.close();
      unlock();
    };
  }, [showPrompt]);

  const handleAllowAccess = async () => {
    setStep(1);

    // 1. Request Notification Permission First
    try {
      const { requestFirebaseNotificationPermission } = await import('../firebase');
      const token = await requestFirebaseNotificationPermission();
      
      if (token) {
        console.log('[PermissionPrompter] FCM token acquired');
        const userStr = localStorage.getItem('user');
        if (userStr) {
          try {
            const API = import.meta.env.VITE_API_URL || '';
            await fetch(`${API}/api/auth/fcm-token`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fcmToken: token }),
            });
          } catch (err) {
            console.warn('[PermissionPrompter] Backend token save failed', err);
          }
        }
      }
    } catch (err) {
      console.warn('[PermissionPrompter] Notification error', err);
    }

    // 2. Request Location Permission Second
    try {
      if ('geolocation' in navigator) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            () => {
              console.log('[PermissionPrompter] Location granted');
              resolve();
            },
            (err) => {
              console.warn('[PermissionPrompter] Location denied or error', err.message);
              resolve();
            },
            { enableHighAccuracy: true, timeout: 10000 }
          );
        });
      }
    } catch (err) {
      console.warn('[PermissionPrompter] Location error', err);
    }

    // Done
    setStep(2);
    localStorage.setItem('hasPromptedPermissions', 'true');
    setTimeout(() => {
      setShowPrompt(false);
    }, 500);
  };

  const handleDismiss = () => {
    // If they dismiss, we won't ask again automatically, they can enable later in settings
    localStorage.setItem('hasPromptedPermissions', 'true');
    setShowPrompt(false);
  };

  if (!showPrompt) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={event => { event.preventDefault(); handleDismiss(); }}
      className="muna-dialog permission-dialog bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl relative"
    >
        
        {/* Close Button */}
        <button 
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss access prompt"
          title="Dismiss access prompt"
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 bg-gray-50 rounded-full p-2 transition-colors"
        >
          <XMarkIcon className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center text-center mt-4">
          <div className="flex -space-x-4 mb-6">
            <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center border-4 border-white shadow-sm relative z-10">
              <MapPinIcon className="w-8 h-8 text-amber-600" />
            </div>
            <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center border-4 border-white shadow-sm">
              <BellAlertIcon className="w-8 h-8 text-blue-600" />
            </div>
          </div>

          <h2 id={titleId} className="text-2xl font-bold text-gray-900 mb-2 font-display">
            Better Experience
          </h2>
          <p id={descriptionId} className="text-gray-500 text-sm mb-8 px-2 leading-relaxed">
            Allow location to find stores near you, and notifications to keep up with your orders. You can change these permissions in your browser settings.
          </p>

          <div className="w-full space-y-3">
            <button
              type="button"
              onClick={handleAllowAccess}
              disabled={step !== 0}
              className={`w-full py-4 px-6 rounded-2xl font-semibold text-white transition-all shadow-lg ${
                step === 0 
                  ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/30 active:scale-[0.98]'
                  : 'bg-green-500 shadow-green-500/30 cursor-not-allowed'
              }`}
            >
              {step === 0 ? 'Allow Access' : step === 1 ? 'Setting up...' : 'All Set! 🎉'}
            </button>
            
            <button
              type="button"
              onClick={handleDismiss}
              className="w-full py-3 px-6 rounded-2xl font-medium text-gray-500 hover:bg-gray-50 transition-colors"
            >
              Maybe Later
            </button>
          </div>
        </div>
    </dialog>
  );
};

export default PermissionPrompter;
