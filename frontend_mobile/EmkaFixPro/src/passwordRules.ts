export interface NewAccount {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
}

// What can be checked while typing; the API also refuses common passwords. Same rules as the web page.
export const PASSWORD_RULES: { key: string; met: (v: NewAccount) => boolean }[] = [
  { key: "signup.rule_length", met: (v) => v.password.length >= 8 },
  { key: "signup.rule_not_numeric", met: (v) => v.password !== "" && !/^\d+$/.test(v.password) },
  {
    key: "signup.rule_not_name",
    met: (v) => v.password !== "" && ![v.first_name, v.last_name, v.email.split("@")[0]].some(
      (x) => x.trim().length > 2 && v.password.toLowerCase().includes(x.trim().toLowerCase())),
  },
];
