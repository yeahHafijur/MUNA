import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Save } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { fetchAccountJSON, profileError } from '../utils/accountWorkspace';

export default function AccountDetails() {
    const { user, updateUser } = useAuth();
    return <DetailsForm key={user._id} user={user} updateUser={updateUser} />;
}
function DetailsForm({ user, updateUser }) {
    const [name, setName] = useState(user.name || '');
    const [phone, setPhone] = useState(user.phone || '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const busy = useRef(false);
    const save = async (event) => {
        event.preventDefault();
        const invalid =
            profileError(name, phone) ||
            (user.phone && !phone.trim()
                ? 'Enter a valid 10-digit phone number'
                : '');
        if (invalid) {
            setError(invalid);
            return;
        }
        if (busy.current) return;
        busy.current = true;
        setSaving(true);
        setError('');
        try {
            const data = await fetchAccountJSON('/api/user/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name.trim(),
                    ...(phone.trim() ? { phone: phone.trim() } : {}),
                }),
            });
            if (
                updateUser({
                    _id: user._id,
                    name: data.user.name,
                    phone: data.user.phone,
                })
            )
                toast.success('Personal details saved');
        } catch (error) {
            setError(error.message);
        } finally {
            busy.current = false;
            setSaving(false);
        }
    };
    return (
        <section className="account-section">
            <h2>Personal details</h2>
            <form className="account-form" onSubmit={save}>
                <label className="account-field">
                    Full name
                    <input
                        autoComplete="name"
                        required
                        maxLength={120}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                    />
                </label>
                <label className="account-field">
                    Google sign-in email
                    <input type="email" value={user.email || ''} readOnly />
                </label>
                <label className="account-field">
                    Phone number
                    <input
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        pattern="[0-9]{10}"
                        maxLength={10}
                        required={!!user.phone}
                        value={phone}
                        onChange={(event) =>
                            setPhone(event.target.value.replace(/\D/g, ''))
                        }
                    />
                </label>
                {error && (
                    <p role="alert" className="account-notice">
                        {error}
                    </p>
                )}
                <div className="account-actions">
                    <Link className="account-button" to="/profile">
                        Back to account
                    </Link>
                    <button
                        className="account-button primary"
                        disabled={saving}
                    >
                        <Save size={16} />
                        {saving ? 'Saving...' : 'Save details'}
                    </button>
                </div>
            </form>
        </section>
    );
}
