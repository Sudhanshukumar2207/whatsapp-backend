import mongoose from 'mongoose';

const contactSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, index: true },
    phone: { type: String, required: true },
    name: { type: String, default: '' },
    profileName: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    labels: [{ type: String }],
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Contact', contactSchema);
