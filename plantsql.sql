CREATE DATABASE plant2_db;

USE plant2_db;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    fname VARCHAR(100),
    fsurname VARCHAR(100),
    fpassword VARCHAR(255),
    femail VARCHAR(255)
);