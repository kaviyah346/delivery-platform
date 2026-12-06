package com.ups.logistics.service;

import com.ups.logistics.dto.auth.AuthResponse;
import com.ups.logistics.dto.auth.GoogleAuthRequest;
import com.ups.logistics.dto.auth.LoginRequest;
import com.ups.logistics.dto.auth.RegisterRequest;
import com.ups.logistics.dto.auth.UserDto;

public interface AuthService {
    AuthResponse register(RegisterRequest request);
    AuthResponse login(LoginRequest request);
    AuthResponse loginDemo();
    AuthResponse loginDemoAdmin();
    AuthResponse authenticateGoogle(GoogleAuthRequest request);
    UserDto getCurrentUser(String email);
}
