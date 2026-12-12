import express from 'express';
import { health } from './routes/health.ts';

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.use('/api', health);
app.listen(port, () => console.log(`StudyFlow API http://localhost:${port}`));
