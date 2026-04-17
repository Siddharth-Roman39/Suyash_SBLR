import Session from '../models/session.model.js';

export async function createSession(data) {
  return Session.create(data);
}

export async function getSessionById(id) {
  return Session.findById(id);
}

export async function getSessionsByUser(userId) {
  return Session.find({ userId }).sort({ createdAt: -1 });
}

export async function updateSession(id, updates) {
  return Session.findByIdAndUpdate(id, updates, { new: true });
}

export async function deleteSession(id) {
  return Session.findByIdAndDelete(id);
}
