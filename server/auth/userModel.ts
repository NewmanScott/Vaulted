import mongoose from "mongoose";
import type { Account } from "../../src/types.ts";

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    /** Goes up when the password changes, which ends every session signed with an earlier one.
     * Missing means 0. It has no default, because saving a profile would write that over a change made meanwhile. */
    sessionVersion: { type: Number },
    firstName: { type: String, default: "", maxlength: 50 },
    lastName: { type: String, default: "", maxlength: 50 },
    email: { type: String, default: "", maxlength: 120 },
    dateOfBirth: { type: Date, default: null },
  },
  { timestamps: true, collection: "users" }
);

export const User = mongoose.model("User", userSchema);

export function serializeUser(user: {
  _id: unknown;
  username: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  dateOfBirth?: Date | null;
}): Account {
  return {
    id: String(user._id),
    username: user.username,
    firstName: user.firstName || "",
    lastName: user.lastName || "",
    email: user.email || "",
    dateOfBirth: user.dateOfBirth
      ? user.dateOfBirth.toISOString().slice(0, 10)
      : "",
  };
}
