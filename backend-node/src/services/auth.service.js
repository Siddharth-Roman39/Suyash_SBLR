import User from '../models/user.model.js';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

const generateToken = (id) => jwt.sign({ id }, config.jwtSecret, { expiresIn: '30d' });

export const registerUserService = async (username, email, password) => {
    const userExists = await User.findOne({ email });
    if (userExists) throw new Error('User already exists');

    const user = await User.create({ username, email, password });
    if (user) {
        return { _id: user.id, username: user.username, email: user.email, token: generateToken(user._id) };
    }
    throw new Error('Invalid user data');
};

export const loginUserService = async (email, password) => {
    const user = await User.findOne({ email });
    if (user && (await user.matchPassword(password))) {
        return { _id: user.id, username: user.username, email: user.email, token: generateToken(user._id) };
    }
    throw new Error('Invalid email or password');
};
