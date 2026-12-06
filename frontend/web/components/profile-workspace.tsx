"use client";

import { useState } from "react";
import type {
  ProfileEvidenceDto,
  UploadedDocumentDto,
} from "@/lib/services/document-service";
import type { CandidateProfileDto } from "@/lib/services/profile-service";
import { ProfileForm } from "@/components/profile-form";
import { ProfileVerificationCenter } from "@/components/profile-verification-center";

export function ProfileWorkspace({
  initialProfile,
  initialDocuments,
  initialEvidences,
}: {
  initialProfile: CandidateProfileDto;
  initialDocuments: UploadedDocumentDto[];
  initialEvidences: ProfileEvidenceDto[];
}) {
  const [profile, setProfile] = useState<CandidateProfileDto>(initialProfile);

  return (
    <div className="space-y-8">
      <ProfileVerificationCenter
        initialDocuments={initialDocuments}
        initialEvidences={initialEvidences}
        onProfileUpdated={(updated) => setProfile(updated)}
      />
      <ProfileForm key={profile.updatedAt} initialProfile={profile} />
    </div>
  );
}
