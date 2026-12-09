import mongoose, { Schema, Document, Model } from "mongoose";

export interface IAdminAuditLog extends Document {
  actorClerkId: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  ipHash: string;
  createdAt: Date;
}

const AdminAuditLogSchema = new Schema<IAdminAuditLog>(
  {
    actorClerkId: { type: String, default: "", trim: true },
    actorEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    action: { type: String, required: true, trim: true, maxlength: 120 },
    resourceType: { type: String, required: true, trim: true, maxlength: 80 },
    resourceId: { type: String, required: true, trim: true, maxlength: 160 },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
    ipHash: { type: String, default: "", trim: true, maxlength: 64 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

AdminAuditLogSchema.index({ createdAt: -1 });
AdminAuditLogSchema.index({ resourceType: 1, resourceId: 1 });

const AdminAuditLog: Model<IAdminAuditLog> =
  mongoose.models.AdminAuditLog ||
  mongoose.model<IAdminAuditLog>("AdminAuditLog", AdminAuditLogSchema);

export default AdminAuditLog;
