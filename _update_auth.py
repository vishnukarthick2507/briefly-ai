path = 'src/lib/services/auth-service.ts'
with open(path, 'r') as f:
    content = f.read()

# Add phone and company to AuthUser
old = '''export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role?: UserRole;
}'''
new = '''export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  role?: UserRole;
}'''
assert old in content, 'AuthUser not found'
content = content.replace(old, new, 1)

# Add phone and company to SignUpInput
old2 = '''export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}'''
new2 = '''export interface SignUpInput {
  name: string;
  email: string;
  phone?: string;
  company?: string;
  password: string;
}'''
assert old2 in content, 'SignUpInput not found'
content = content.replace(old2, new2, 1)

# Update serverAuthService.signUpWithPassword to pass phone and company
old3 = '''    const data = await authFetch<{ user: AuthUser; needsEmailConfirmation: boolean }>(
      "/api/auth/signup",
      {
        method: "POST",
        json: {
          name: input.name.trim(),
          email: input.email.trim(),
          password: input.password,
        },
      },
    );'''
new3 = '''    const data = await authFetch<{ user: AuthUser; needsEmailConfirmation: boolean }>(
      "/api/auth/signup",
      {
        method: "POST",
        json: {
          name: input.name.trim(),
          email: input.email.trim(),
          phone: input.phone?.trim() || "",
          company: input.company?.trim() || "",
          password: input.password,
        },
      },
    );'''
assert old3 in content, 'signUpWithPassword not found'
content = content.replace(old3, new3, 1)

# Update demoAuthService.signUpWithPassword to include phone and company
old4 = """  async signUpWithPassword(input) {
    await wait(900);
    const user: AuthUser = {
      id: `demo-${input.email.trim().toLowerCase()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      role: "client",
    };"""
new4 = """  async signUpWithPassword(input) {
    await wait(900);
    const user: AuthUser = {
      id: `demo-${input.email.trim().toLowerCase()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone?.trim() || "",
      company: input.company?.trim() || "",
      role: "client",
    };"""
assert old4 in content, 'demo signUpWithPassword not found'
content = content.replace(old4, new4, 1)

with open(path, 'w') as f:
    f.write(content)
print('done')
