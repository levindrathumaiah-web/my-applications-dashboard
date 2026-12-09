package com.edb.my_applications_api.controller;

import com.edb.my_applications_api.entity.User;
import com.edb.my_applications_api.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

@RestController
@RequestMapping("/auth")
@CrossOrigin(origins = "http://localhost:4200")
public class AuthController {

  private final UserRepository userRepository;

  public AuthController(UserRepository userRepository) {
    this.userRepository = userRepository;
  }

  @PostMapping("/login")
  @Transactional(readOnly = true)
  public ResponseEntity<?> login(@RequestBody Map<String, String> credentials) {
    String email = trimOrEmpty(credentials.get("email"));
    String password = credentials.getOrDefault("password", "");

    return findUserByEmail(email)
      .filter(user -> Objects.equals(user.getPasswordHash(), password))
      .<ResponseEntity<?>>map(user -> ResponseEntity.ok(toUserResponse(user)))
      .orElseGet(() -> ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .body(Map.of("message", "Invalid email or password.")));
  }

  @PostMapping("/register")
  @Transactional
  public ResponseEntity<?> register(@RequestBody Map<String, String> payload) {
    String firstName = trimOrEmpty(payload.get("firstName"));
    String lastName = trimOrEmpty(payload.get("lastName"));
    String gender = trimOrEmpty(payload.get("gender"));
    String dobStr = trimOrEmpty(payload.get("dateOfBirth"));
    String email = trimOrEmpty(payload.get("email"));
    String password = payload.getOrDefault("password", "");

    if (firstName.isEmpty() || lastName.isEmpty() || email.isEmpty() || password.isEmpty()) {
      return ResponseEntity.badRequest()
        .body(Map.of("message", "First name, last name, email, and password are required."));
    }

    if (findUserByEmail(email).isPresent()) {
      return ResponseEntity.status(HttpStatus.CONFLICT)
        .body(Map.of("message", "An account with this email already exists."));
    }

    LocalDate dateOfBirth = null;
    if (!dobStr.isEmpty()) {
      try {
        dateOfBirth = LocalDate.parse(dobStr);
      } catch (DateTimeParseException e) {
        return ResponseEntity.badRequest()
          .body(Map.of("message", "Invalid date of birth format. Expected YYYY-MM-DD."));
      }
    }

    User newUser = new User();
    newUser.setFirstName(firstName);
    newUser.setLastName(lastName);
    newUser.setGender(gender.isEmpty() ? null : gender);
    newUser.setDateOfBirth(dateOfBirth);
    newUser.setEmail(email);
    newUser.setPasswordHash(password);

    return ResponseEntity.status(HttpStatus.CREATED)
      .body(toUserResponse(userRepository.save(newUser)));
  }

  private Optional<User> findUserByEmail(String email) {
    if (email.isEmpty()) return Optional.empty();
    return userRepository.findAll().stream()
      .filter(u -> u.getEmail() != null && u.getEmail().trim().equalsIgnoreCase(email))
      .findFirst();
  }

  private Map<String, Object> toUserResponse(User user) {
    return Map.of(
      "userId", user.getUserId(),
      "firstName", user.getFirstName() != null ? user.getFirstName() : "",
      "lastName", user.getLastName() != null ? user.getLastName() : "",
      "email", user.getEmail() != null ? user.getEmail() : ""
    );
  }

  private String trimOrEmpty(String value) {
    return value != null ? value.trim() : "";
  }
}
