import { Minus, Plus } from 'lucide-react';
export default function QuantityControl({
    name,
    quantity,
    onChange,
    disabled = false,
    unavailable = false,
}) {
    return (
        <div className="shopping-quantity">
            <button
                type="button"
                aria-label={'Decrease ' + name}
                title="Decrease quantity"
                disabled={disabled}
                onClick={() => onChange(quantity - 1)}
            >
                <Minus size={15} />
            </button>
            <span aria-label={'Quantity of ' + name}>{quantity}</span>
            <button
                type="button"
                aria-label={'Increase ' + name}
                title="Increase quantity"
                disabled={disabled || unavailable || quantity >= 50}
                onClick={() => onChange(quantity + 1)}
            >
                <Plus size={15} />
            </button>
        </div>
    );
}
