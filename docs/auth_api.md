# Authentication API Specification (IAM Service)

Base URL: `/api/v1/auth`

All responses follow the standard `AuthResponse` wrapper format.

---

## 1. Login
Authenticate a user with username and password.

- **Method**: `POST`
- **Endpoint**: `/login`

**Request Body (`LoginRequest`)**:
```json
{
  "username": "string",
  "password": "string"
}
```

**Response**: Standard `AuthResponse` where `data` is a `TokenResponse` object.

---

## 2. Register a Driver
Create a pending driver profile. The account receives the `DRIVER` role and
Fleet creates the corresponding driver projection asynchronously.

- **Method**: `POST`
- **Endpoint**: `/register-driver`

**Request Body (`DriverRegisterRequest`)**:
```json
{
  "fullName": "string",
  "phoneNumber": "string",
  "email": "string (optional)",
  "password": "string",
  "nationalId": "string",
  "licenseNumber": "string",
  "licenseClass": "B2"
}
```

**Response**: Standard `AuthResponse` where `data` is a `TokenResponse`.

---

## 4. Verify Phone OTP
Verify the OTP sent to the phone number during registration.

- **Method**: `POST`
- **Endpoint**: `/verify-otp/phone`

**Request Body (`OtpVerifyRequest`)**:
```json
{
  "target": "string (Phone number)",
  "otp": "string",
  "registerToken": "string (Optional, used when verifying phone after email verification)"
}
```

**Response**: Standard `AuthResponse` where `data` is typically a `TokenResponse` upon successful verification and registration.

---

## 5. Verify Email OTP
Verify the OTP sent to the email address during registration.

- **Method**: `POST`
- **Endpoint**: `/verify-otp/email`

**Request Body (`OtpVerifyRequest`)**:
```json
{
  "target": "string (Email address)",
  "otp": "string",
  "registerToken": "string (Optional)"
}
```

**Response**: Standard `AuthResponse` where `data` is typically a `TokenResponse` upon successful verification.

---

## 6. Social Login
Login using a social provider (e.g., Google, Facebook).

- **Method**: `POST`
- **Endpoint**: `/social`

**Request Body (`SocialLoginRequest`)**:
```json
{
  "token": "string (Social Provider Access Token / ID Token)",
  "provider": "string (e.g., 'GOOGLE', 'FACEBOOK')"
}
```

**Response**: Standard `AuthResponse` where `data` is a `TokenResponse`.

---

## Shared Models

### AuthResponse
All endpoints return this standard wrapper format:
```json
{
  "status": 200, // HTTP Status code
  "message": "string (Success or Error message)",
  "data": {} // Varies by endpoint (Can be TokenResponse, or a Register-Token string)
}
```

### TokenResponse
Returned in the `data` field of `AuthResponse` upon successful authentication:
```json
{
  "accessToken": "string",
  "refreshToken": "string",
  "tokenType": "string (e.g., 'Bearer')",
  "expiresIn": 3600 // Expiration time in seconds
}
```
