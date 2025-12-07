import express from 'express';
// Import generated API client from the generated code
// import { ApiClient } from './generated';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// TODO: Add your API routes here using the generated client
// This section will be automatically replaced with routes generated from the OpenAPI specification

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

