SELECT 'CREATE DATABASE ridemate_campus_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ridemate_campus_test')\gexec
