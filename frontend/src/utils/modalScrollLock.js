const locks = new Set();
let previousOverflow = '';

export const lockBodyScroll = () => {
    if (!locks.size) previousOverflow = document.body.style.overflow;
    const lock = Symbol('modal');
    locks.add(lock);
    document.body.style.overflow = 'hidden';
    return () => {
        if (locks.delete(lock) && !locks.size) {
            document.body.style.overflow = previousOverflow;
        }
    };
};
