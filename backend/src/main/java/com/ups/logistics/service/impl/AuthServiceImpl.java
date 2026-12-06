package com.ups.logistics.service.impl;

import com.ups.logistics.dto.auth.AuthResponse;
import com.ups.logistics.dto.auth.GoogleAuthRequest;
import com.ups.logistics.dto.auth.LoginRequest;
import com.ups.logistics.dto.auth.RegisterRequest;
import com.ups.logistics.dto.auth.UserDto;
import com.ups.logistics.entity.User;
import com.ups.logistics.enums.AuthProvider;
import com.ups.logistics.exception.BadRequestException;
import com.ups.logistics.exception.ResourceNotFoundException;
import com.ups.logistics.exception.UnauthorizedException;
import com.ups.logistics.repository.UserRepository;
import com.ups.logistics.security.JwtService;
import com.ups.logistics.service.AuthService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Service
@Transactional
public class AuthServiceImpl implements AuthService {

    public static final String DEMO_EMAIL = "dispatcher@devcore.com";
    public static final String ADMIN_EMAIL = "admin@devcore.com";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RestClient restClient;
    private final String googleClientId;

    public AuthServiceImpl(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @Value("${app.google.client-id:}") String googleClientId) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.restClient = RestClient.create();
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
    }

    @Override
    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.getEmail());
        if (userRepository.existsByEmail(email)) {
            throw new BadRequestException("An account with this email already exists.");
        }

        User user = new User(
                request.getName().trim(),
                email,
                passwordEncoder.encode(request.getPassword()),
                "DISPATCHER",
                AuthProvider.LOCAL
        );
        User saved = userRepository.save(user);
        return buildAuthResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String email = normalizeEmail(request.getEmail());
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UnauthorizedException("Invalid email or password."));

        if (user.getPassword() == null || user.getPassword().isBlank()) {
            throw new UnauthorizedException("This account uses Google Sign-In. Please sign in with Google.");
        }

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new UnauthorizedException("Invalid email or password.");
        }

        return buildAuthResponse(user);
    }

    @Override
    public AuthResponse loginDemo() {
        User demoUser = userRepository.findByEmail(DEMO_EMAIL).orElseGet(() -> {
            User user = new User(
                    "Demo Dispatcher",
                    DEMO_EMAIL,
                    passwordEncoder.encode("demo1234"),
                    "DISPATCHER",
                    AuthProvider.LOCAL
            );
            return userRepository.save(user);
        });
        return buildAuthResponse(demoUser);
    }

    @Override
    public AuthResponse loginDemoAdmin() {
        User adminUser = userRepository.findByEmail(ADMIN_EMAIL).orElseGet(() -> {
            User user = new User(
                    "Fleet Admin",
                    ADMIN_EMAIL,
                    passwordEncoder.encode("admin1234"),
                    "ADMIN",
                    AuthProvider.LOCAL
            );
            return userRepository.save(user);
        });
        return buildAuthResponse(adminUser);
    }

    @Override
    public AuthResponse authenticateGoogle(GoogleAuthRequest request) {
        if (googleClientId.isEmpty()) {
            throw new BadRequestException("Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID).");
        }

        Map<String, Object> tokenInfo;
        try {
            tokenInfo = restClient.get()
                    .uri("https://oauth2.googleapis.com/tokeninfo?id_token={token}", request.getCredential().trim())
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
        } catch (Exception ex) {
            throw new UnauthorizedException("Invalid or expired Google credential.");
        }

        if (tokenInfo == null) {
            throw new UnauthorizedException("Unable to verify Google credential.");
        }

        String aud = stringClaim(tokenInfo, "aud");
        String iss = stringClaim(tokenInfo, "iss");
        String email = normalizeEmail(stringClaim(tokenInfo, "email"));
        String emailVerified = stringClaim(tokenInfo, "email_verified");
        String name = stringClaim(tokenInfo, "name");
        String picture = stringClaim(tokenInfo, "picture");

        if (!googleClientId.equals(aud)) {
            throw new UnauthorizedException("Google token audience mismatch.");
        }
        if (!"accounts.google.com".equals(iss) && !"https://accounts.google.com".equals(iss)) {
            throw new UnauthorizedException("Invalid Google token issuer.");
        }
        if (email.isEmpty() || !"true".equalsIgnoreCase(emailVerified)) {
            throw new UnauthorizedException("Google account email is missing or not verified.");
        }

        User user = userRepository.findByEmail(email).orElseGet(() -> {
            String displayName = name.isEmpty() ? email.substring(0, email.indexOf('@')) : name;
            User created = new User(displayName, email, null, "DISPATCHER", AuthProvider.GOOGLE);
            created.setPictureUrl(picture.isEmpty() ? null : picture);
            return created;
        });

        if (!name.isEmpty() && (user.getName() == null || user.getName().isBlank())) {
            user.setName(name);
        }
        if (!picture.isEmpty()) {
            user.setPictureUrl(picture);
        }

        User saved = userRepository.save(user);
        return buildAuthResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public UserDto getCurrentUser(String email) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return UserDto.fromEntity(user);
    }

    private AuthResponse buildAuthResponse(User user) {
        String token = jwtService.generateToken(user);
        return new AuthResponse(token, jwtService.getExpirationMs(), UserDto.fromEntity(user));
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    private String stringClaim(Map<String, Object> claims, String key) {
        Object value = claims.get(key);
        return value != null ? value.toString().trim() : "";
    }
}
