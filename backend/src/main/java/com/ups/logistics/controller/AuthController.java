package com.ups.logistics.controller;

import com.ups.logistics.dto.ApiResponse;
import com.ups.logistics.dto.auth.AuthResponse;
import com.ups.logistics.dto.auth.GoogleAuthRequest;
import com.ups.logistics.dto.auth.LoginRequest;
import com.ups.logistics.dto.auth.RegisterRequest;
import com.ups.logistics.dto.auth.UserDto;
import com.ups.logistics.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created("Account registered successfully", response));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest request) {
        AuthResponse response = authService.login(request);
        return ResponseEntity.ok(ApiResponse.ok("Signed in successfully", response));
    }

    @PostMapping("/demo")
    public ResponseEntity<ApiResponse<AuthResponse>> loginDemo() {
        AuthResponse response = authService.loginDemo();
        return ResponseEntity.ok(ApiResponse.ok("Signed in as Demo Dispatcher", response));
    }

    @PostMapping("/demo-admin")
    public ResponseEntity<ApiResponse<AuthResponse>> loginDemoAdmin() {
        AuthResponse response = authService.loginDemoAdmin();
        return ResponseEntity.ok(ApiResponse.ok("Signed in as Fleet Admin", response));
    }

    @PostMapping("/google")
    public ResponseEntity<ApiResponse<AuthResponse>> googleLogin(@Valid @RequestBody GoogleAuthRequest request) {
        AuthResponse response = authService.authenticateGoogle(request);
        return ResponseEntity.ok(ApiResponse.ok("Signed in with Google successfully", response));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserDto>> getCurrentUser(Authentication authentication) {
        UserDto user = authService.getCurrentUser(authentication.getName());
        return ResponseEntity.ok(ApiResponse.ok("Authenticated user retrieved", user));
    }
}
