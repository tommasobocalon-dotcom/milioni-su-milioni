import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { PartnerPageHeader } from "@/components/partner/page-header";
import { ProfileForm } from "@/components/partner/profile-form";
import { PartnerSkeleton } from "@/components/partner/skeleton";
import { requirePartner } from "@/lib/auth/session";
import { formatOpeningHours } from "@/lib/domain/profile-fields";
import { db } from "@/lib/db/client";
import { asPartner } from "@/lib/db/tenant";
import { partners, users } from "@/lib/db/schema";

export const metadata = { title: "Modifica profilo" };

export default function EditProfilePage() {
  return (
    <Suspense fallback={<PartnerSkeleton />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const { user, partner, memberRole } = await requirePartner({ allowView: true });
  const [[p], [u]] = await Promise.all([
    asPartner(partner.id, (tx) =>
      tx
        .select({
          businessName: partners.businessName,
          vatNumber: partners.vatNumber,
          address: partners.address,
          tagline: partners.tagline,
          description: partners.description,
          phone: partners.phone,
          email: partners.email,
          specialties: partners.specialties,
          openingHours: partners.openingHours,
          foundedYear: partners.foundedYear,
          hideDirectContacts: partners.hideDirectContacts,
        })
        .from(partners)
        .where(eq(partners.id, partner.id)),
    ),
    db.select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, user.id)),
  ]);
  const [firstName, ...rest] = user.name.split(" ");

  return (
    <div className="flex flex-col gap-6">
      <PartnerPageHeader title="Modifica profilo" subtitle="I tuoi dati, quelli della tua azienda e della scheda pubblica" partnerName={partner.displayName} logoUrl={partner.logoUrl} />
      <ProfileForm
        partnerId={partner.id}
        canEditFiscal={memberRole === "owner"}
        values={{
          ...p,
          address: p.address ?? "",
          openingHours: formatOpeningHours(p.openingHours),
          displayName: partner.displayName,
          logoUrl: partner.logoUrl,
          avatarUrl: u?.avatarUrl ?? null,
          firstName,
          lastName: rest.join(" "),
        }}
      />
    </div>
  );
}
