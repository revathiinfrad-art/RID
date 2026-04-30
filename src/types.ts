/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum PlotStatus {
  AVAILABLE = 'Available',
  SOLD = 'Sold',
  RESERVED = 'Reserved',
}

export enum EmployeeRole {
  ADMIN = 'admin',
  STAFF = 'staff',
}

export interface Employee {
  id: string; // Document ID
  employeeId: string;
  username: string;
  name: string;
  email: string;
  phoneNumber?: string;
  role: EmployeeRole;
  photoUrl?: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string; // YYYY-MM-DD
  signInTime: any; // Firestore Timestamp
  signOutTime: any; // Firestore Timestamp | null
  signInPhoto: string; // Base64 selfie
  signOutPhoto: string | null; // Base64 selfie
  signInLocation?: { lat: number; lng: number };
  signOutLocation?: { lat: number; lng: number } | null;
  status: 'present' | 'absent' | 'leave';
}

export interface Project {
  id: string;
  name: string;
  location: string;
  description: string;
  imageUrl: string;
  layoutUrl?: string;
  totalPlots: number;
  availablePlots?: number;
  createdAt: any; // Firestore Timestamp
  updatedAt: any; // Firestore Timestamp
}

export interface Plot {
  id: string;
  projectId: string;
  plotNumber: string;
  size: string;
  status: PlotStatus;
  price: number;
  facing: string;
  customerName?: string;
  customerContact?: string;
  updatedBy: string; // Employee ID
  updatedAt: any; // Firestore Timestamp
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  createdAt: any;
  link?: string;
}
