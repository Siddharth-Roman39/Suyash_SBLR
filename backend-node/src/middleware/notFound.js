export const notFound = (req, res, next) => {
    res.status(404).json({ status: 'error', message: 'Endpoint Not Found', service: 'backend' });
};
