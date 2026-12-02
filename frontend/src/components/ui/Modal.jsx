import { useEffect, useRef, useId } from 'react';
import { lockBodyScroll } from '../../utils/modalScrollLock';

const Modal = ({ isOpen, onClose, title, children, maxWidth = 'max-w-md' }) => {
    const dialogRef = useRef(null);
    const titleId = useId();
    useEffect(() => {
        if (!isOpen) return;
        const dialog = dialogRef.current;
        dialog.showModal();
        const unlock = lockBodyScroll();
        return () => { dialog.close(); unlock(); };
    }, [isOpen]);

    if (!isOpen) return null;
    return (
        <dialog
            ref={dialogRef}
            aria-labelledby={titleId}
            className={`muna-dialog sheet-dialog p-0 bg-transparent ${maxWidth}`}
            onCancel={event => { event.preventDefault(); onClose(); }}
            onClick={event => { if (event.target === event.currentTarget) onClose(); }}
        >
            <div className="relative w-full bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
                {/* Drag Handle for Mobile */}
                <div className="w-full flex justify-center pt-3 pb-1 sm:hidden">
                    <div className="w-12 h-1.5 bg-slate-200 rounded-full"></div>
                </div>

                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 id={titleId} className="text-xl font-black text-slate-800 tracking-tight">{title}</h3>
                    <button 
                        type="button"
                        aria-label="Close"
                        onClick={onClose}
                        className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition-colors active:scale-90"
                    >
                        <svg fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 max-h-[75vh] overflow-y-auto overscroll-contain">
                    {children}
                </div>

            </div>
        </dialog>
    );
};

export default Modal;
