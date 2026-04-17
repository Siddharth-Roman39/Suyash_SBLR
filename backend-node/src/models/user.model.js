import mongoose from 'mongoose';

const userSchema = mongoose.Schema({
    username: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true }
}, { timestamps: true });

// Preserving our local method for auth logic so tests don't break
userSchema.methods.matchPassword = async function(enteredPassword) {
    return enteredPassword === this.password;
};

const User = mongoose.model('User', userSchema);
export default User;
