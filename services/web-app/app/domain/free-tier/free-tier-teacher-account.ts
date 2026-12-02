type TermsWrite = {
  name: string;
  passwordHash: string;
  termsAcceptedAt: Date;
  termsVersion: string;
};

/** Fields written when a released teacher creates their free-tier account. */
export function freeTierTeacherUserData(
  args: TermsWrite & { email: string }
): {
  email: string;
  name: string;
  termsAcceptedAt: Date;
  termsVersion: string;
  password: { create: { hash: string } };
};
export function freeTierTeacherUserData(args: TermsWrite): {
  name: string;
  termsAcceptedAt: Date;
  termsVersion: string;
  password: {
    upsert: {
      create: { hash: string };
      update: { hash: string };
    };
  };
};
export function freeTierTeacherUserData(args: TermsWrite & { email?: string }) {
  const acceptance = {
    termsAcceptedAt: args.termsAcceptedAt,
    termsVersion: args.termsVersion,
  };
  const name = args.name.trim();
  if (args.email) {
    return {
      email: args.email,
      name,
      ...acceptance,
      password: { create: { hash: args.passwordHash } },
    };
  }
  return {
    name,
    ...acceptance,
    password: {
      upsert: {
        create: { hash: args.passwordHash },
        update: { hash: args.passwordHash },
      },
    },
  };
}
