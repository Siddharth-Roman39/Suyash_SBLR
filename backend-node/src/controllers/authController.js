import asyncHandler from 'express-async-handler';
import { registerUserService, loginUserService } from '../services/auth.service.js';

export const registerUser = asyncHandler(async (req, res) => {
    const { username, email, password } = req.body;
    const user = await registerUserService(username, email, password);
    res.status(201).json(user);
});

export const loginUser = asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await loginUserService(email, password);
    res.json(user);
});
