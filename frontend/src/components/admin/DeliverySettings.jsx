import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import Modal from '../ui/Modal';
import { fetchAdminJSON, invalidateAdminWorkspace } from '../../utils/adminWorkspace';

const fields = [
    ['maxRange', 'Delivery radius (km)', 5, 0.1, 0.1],
    ['minimumCharge', 'Base delivery charge (₹)', 0, 0, 0.01],
    ['minimumDistance', 'Distance included in base charge (km)', 1, 0, 0.1],
    ['chargePerKm', 'Each additional km (₹)', 0, 0, 0.01],
];

export default function DeliverySettings({ shop, onClose }) {
    const client = useQueryClient();
    const [values, setValues] = useState(() => Object.fromEntries(
        fields.map(([key, , fallback]) => [key, shop.deliverySettings?.[key] ?? fallback]),
    ));
    const save = useMutation({
        mutationFn: (deliverySettings) => fetchAdminJSON('/api/shops/' + shop._id, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deliverySettings }),
        }),
        onSuccess: async () => {
            await invalidateAdminWorkspace(client, ['shops']);
            toast.success('Delivery settings saved for ' + shop.name);
            onClose();
        },
    });
    const changes = Object.fromEntries(fields
        .filter(([key, , fallback]) => Number(values[key]) !== (shop.deliverySettings?.[key] ?? fallback))
        .map(([key]) => [key, Number(values[key])]));
    const disabled = save.isPending || !Object.keys(changes).length;
    return (
        <Modal isOpen title="Delivery settings" onClose={() => !save.isPending && onClose()}>
            <form className="space-y-4" onSubmit={event => {
                event.preventDefault();
                if (!disabled) save.mutate(changes);
            }}>
                <h4 className="font-bold text-slate-900">{shop.name}</h4>
                {fields.map(([key, label, , min, step]) => (
                    <label key={key} className="block text-sm font-semibold text-slate-700">
                        {label}
                        <input name={key} type="number" required min={min} max={100000} step={step}
                            className="mt-1 block w-full rounded-lg border border-slate-200 p-3"
                            value={values[key]} disabled={save.isPending}
                            onChange={event => setValues({ ...values, [key]: event.target.value })} />
                    </label>
                ))}
                <p className="text-xs text-slate-600">Extra distance rounds up to the next kilometre. Customers outside the radius cannot order.</p>
                {save.isError && <p role="alert" className="text-sm text-red-700">{save.error.message}</p>}
                <button disabled={disabled} className="w-full rounded-xl bg-amber-400 py-3 text-sm font-bold text-slate-900 disabled:opacity-50">
                    {save.isPending ? 'Saving…' : 'Save delivery settings'}
                </button>
            </form>
        </Modal>
    );
}
