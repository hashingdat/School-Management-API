import express from 'express';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/neon-http';
import { schools } from './db/schema.js';

dotenv.config();

const db = drizzle(process.env.DATABASE_URL);

const app = express();
const port = 3000;

app.use(bodyParser.json());

function haversineDistance(lat1, lon1, lat2, lon2) {
    const toRad = angle => (angle * Math.PI) / 180;
    const R = 6371; // Earth radius in km

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

async function addToDatabase(school) {
    const newSchool = {
        name: school.name,
        address: school.address,
        latitude: parseFloat(school.latitude),
        longitude: parseFloat(school.longitude)
    };

    await db.insert(schools).values(newSchool);
}

async function getSortedSchools(userLat, userLon) {
    const schoolsList = await db.select().from(schools);

    const schoolsWithDistance = schoolsList.map(school => ({
        ...school,
        distance: haversineDistance(userLat, userLon, school.latitude, school.longitude)
    }));

    schoolsWithDistance.sort((a, b) => a.distance - b.distance);

    return schoolsWithDistance;
}

app.get('/', (req, res) => {
    res.send('The School Management API is running.');
});

app.post('/addSchool', async (req, res) => {
    const { name, address, latitude, longitude } = req.body;

    if (!name || !address || !latitude || !longitude) {
        return res.status(400).json({ message: 'All fields are required.' });
    }

    try {
        await addToDatabase({ name, address, latitude, longitude });
        res.status(201).json({ message: 'School added successfully.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error adding school.', error: error.message });
    }
});

app.get('/listSchools', async (req, res) => {
    const { latitude, longitude } = req.query;

    if (!latitude || !longitude) {
        return res.status(400).json({ message: 'Latitude and longitude are required.' });
    }

    const userLat = parseFloat(latitude);
    const userLon = parseFloat(longitude);

    if (isNaN(userLat) || isNaN(userLon)) {
        return res.status(400).json({ message: 'Latitude and longitude must be valid numbers.' });
    }

    try {
        const sortedSchools = await getSortedSchools(userLat, userLon);
        res.status(200).json({ message: 'Schools sorted by distance.', data: sortedSchools });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error retrieving schools.', error: error.message });
    }
});

app.listen(port, () => {
    console.log(`Server is running at ${port}`);
});
