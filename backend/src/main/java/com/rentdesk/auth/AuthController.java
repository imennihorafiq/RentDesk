package com.rentdesk.auth;

import com.rentdesk.common.ApiException;
import com.rentdesk.common.ApiResponse;
import com.rentdesk.common.Database;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
class AuthController {

    private static final Duration TOKEN_LIFETIME = Duration.ofHours(8);
    private static final String REQUIRED = "Kullanıcı adı ve şifre zorunludur.";

    record LoginRequest(@NotBlank(message = REQUIRED) String username, @NotBlank(message = REQUIRED) String password) {
    }

    record LoginResult(String token, AuthUser user) {
    }

    private record StoredUser(AuthUser user, String passwordHash) {
    }

    private final Database db;
    private final PasswordEncoder passwords;
    private final JwtEncoder jwt;

    AuthController(Database db, PasswordEncoder passwords, JwtEncoder jwt) {
        this.db = db;
        this.passwords = passwords;
        this.jwt = jwt;
    }

    @PostMapping("/login")
    ApiResponse<LoginResult> login(@Valid @RequestBody LoginRequest request) {
        AuthUser user = db.list("""
                        SELECT user_id, username, full_name, role, password_hash
                        FROM app_users WHERE username = ?
                        """,
                        (rs, i) -> new StoredUser(
                                new AuthUser(rs.getLong("user_id"), rs.getString("username"),
                                        rs.getString("full_name"), rs.getString("role")),
                                rs.getString("password_hash")),
                        request.username().trim())
                .stream()
                .filter(stored -> passwords.matches(request.password(), stored.passwordHash()))
                .map(StoredUser::user)
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Kullanıcı adı veya şifre hatalı."));

        return ApiResponse.of(new LoginResult(createToken(user), user));
    }

    @GetMapping("/me")
    ApiResponse<AuthUser> me(@AuthenticationPrincipal Jwt token) {
        return ApiResponse.of(new AuthUser(Long.parseLong(token.getSubject()), token.getClaimAsString("username"),
                token.getClaimAsString("fullName"), token.getClaimAsString("role")));
    }

    private String createToken(AuthUser user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(String.valueOf(user.userId()))
                .issuedAt(now)
                .expiresAt(now.plus(TOKEN_LIFETIME))
                .claim("username", user.username())
                .claim("fullName", user.fullName())
                .claim("role", user.role())
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return jwt.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
