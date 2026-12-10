import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { SchoolDetailView } from '@/components/SchoolDetailView';
import { SEED_SCHOOLS } from '@/lib/mock/seed-data';
import { findSchoolBySlug, getSchoolSlug } from '@/lib/ridemate-rules';

export const dynamicParams = false;

export function generateStaticParams() {
  return SEED_SCHOOLS.map((school) => ({
    slug: getSchoolSlug(school),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const school = findSchoolBySlug(SEED_SCHOOLS, slug);
  if (!school) {
    return { title: 'Établissement introuvable' };
  }
  return {
    title: `${school.name} — Covoiturage CSSDA`,
    description: `Covoiturage étudiant gratuit pour ${school.name} (${school.campusLocation}).`,
  };
}

export default async function SchoolDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const school = findSchoolBySlug(SEED_SCHOOLS, slug);
  if (!school) {
    notFound();
  }
  return <SchoolDetailView school={school} />;
}
