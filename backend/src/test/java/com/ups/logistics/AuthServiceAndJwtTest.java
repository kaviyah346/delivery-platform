package com.ups.logistics;

import com.ups.logistics.dto.auth.AuthResponse;
import com.ups.logistics.dto.auth.GoogleAuthRequest;
import com.ups.logistics.dto.auth.LoginRequest;
import com.ups.logistics.dto.auth.RegisterRequest;
import com.ups.logistics.entity.User;
import com.ups.logistics.enums.AuthProvider;
import com.ups.logistics.exception.BadRequestException;
import com.ups.logistics.exception.UnauthorizedException;
import com.ups.logistics.repository.UserRepository;
import com.ups.logistics.security.JwtService;
import com.ups.logistics.service.impl.AuthServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceAndJwtTest {

    @Mock
    private UserRepository userRepository;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private AuthServiceImpl authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        jwtService = new JwtService("plain-secret-key-for-testing-purposes-12345", 3600000L);
        authService = new AuthServiceImpl(userRepository, passwordEncoder, jwtService, "");
    }

    @Test
    void jwtServiceGeneratesAndValidatesToken() {
        User user = new User("Kaviya", "kaviya@example.com", "hash", "DISPATCHER", AuthProvider.LOCAL);
        user.setId(1L);

        String token = jwtService.generateToken(user);
        assertNotNull(token);
        assertTrue(jwtService.isTokenValid(token));
        assertEquals("kaviya@example.com", jwtService.extractEmail(token));
        assertFalse(jwtService.isTokenValid(token + "tampered"));
    }

    @Test
    void registerCreatesUserAndReturnsJwt() {
        RegisterRequest req = new RegisterRequest();
        req.setName("Kaviya");
        req.setEmail("Kaviya@Example.com");
        req.setPassword("secret123");

        when(userRepository.existsByEmail("kaviya@example.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(10L);
            return u;
        });

        AuthResponse response = authService.register(req);

        assertNotNull(response.getToken());
        assertTrue(jwtService.isTokenValid(response.getToken()));
        assertEquals("kaviya@example.com", response.getUser().getEmail());
        assertEquals("LOCAL", response.getUser().getAuthProvider());
    }

    @Test
    void loginRejectsWrongPasswordWithUnauthorized() {
        User existing = new User(
                "Dispatcher",
                "dispatcher@devcore.com",
                passwordEncoder.encode("demo1234"),
                "DISPATCHER",
                AuthProvider.LOCAL
        );
        existing.setId(1L);

        when(userRepository.findByEmail("dispatcher@devcore.com")).thenReturn(Optional.of(existing));

        LoginRequest badReq = new LoginRequest();
        badReq.setEmail("dispatcher@devcore.com");
        badReq.setPassword("wrong-pass");

        assertThrows(UnauthorizedException.class, () -> authService.login(badReq));

        LoginRequest goodReq = new LoginRequest();
        goodReq.setEmail("dispatcher@devcore.com");
        goodReq.setPassword("demo1234");

        AuthResponse ok = authService.login(goodReq);
        assertTrue(jwtService.isTokenValid(ok.getToken()));
    }

    @Test
    void demoLoginIssuesValidJwt() {
        User existing = new User(
                "Demo Dispatcher",
                AuthServiceImpl.DEMO_EMAIL,
                passwordEncoder.encode("demo1234"),
                "DISPATCHER",
                AuthProvider.LOCAL
        );
        existing.setId(1L);

        when(userRepository.findByEmail(AuthServiceImpl.DEMO_EMAIL)).thenReturn(Optional.of(existing));

        AuthResponse response = authService.loginDemo();
        assertNotNull(response.getToken());
        assertEquals(AuthServiceImpl.DEMO_EMAIL, jwtService.extractEmail(response.getToken()));
        assertEquals("DISPATCHER", response.getUser().getRole());
    }

    @Test
    void demoAdminLoginIssuesAdminJwt() {
        User admin = new User(
                "Fleet Admin",
                AuthServiceImpl.ADMIN_EMAIL,
                passwordEncoder.encode("admin1234"),
                "ADMIN",
                AuthProvider.LOCAL
        );
        admin.setId(2L);

        when(userRepository.findByEmail(AuthServiceImpl.ADMIN_EMAIL)).thenReturn(Optional.of(admin));

        AuthResponse response = authService.loginDemoAdmin();
        assertNotNull(response.getToken());
        assertEquals(AuthServiceImpl.ADMIN_EMAIL, jwtService.extractEmail(response.getToken()));
        assertEquals("ADMIN", response.getUser().getRole());
    }

    @Test
    void googleAuthRequiresConfiguredClientId() {
        GoogleAuthRequest req = new GoogleAuthRequest();
        req.setCredential("dummy-token");
        assertThrows(BadRequestException.class, () -> authService.authenticateGoogle(req));
    }
}
