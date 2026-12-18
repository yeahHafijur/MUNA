import { MessageCircle, Phone } from 'lucide-react';
import { vendorOrderContact } from '../../utils/adminWorkspace';

export default function VendorOrderContact({ order }) {
    const contact = vendorOrderContact(order);
    if (!contact) return <small>Vendor phone unavailable</small>;
    const shop = order.shopId?.name || 'vendor';
    return (
        <div className="admin-vendor-contact">
            <a href={contact.call} aria-label={'Call ' + shop + ' at ' + contact.display}>
                <Phone size={14} aria-hidden="true" /> Vendor {contact.display}
            </a>
            {contact.whatsapp && (
                <a className="admin-whatsapp" href={contact.whatsapp}
                    aria-label={'Notify ' + shop + ' on WhatsApp for order #' + order._id.slice(-6).toUpperCase()}
                    target="_blank" rel="noopener noreferrer">
                    <MessageCircle size={16} aria-hidden="true" /> Notify on WhatsApp
                </a>
            )}
        </div>
    );
}
