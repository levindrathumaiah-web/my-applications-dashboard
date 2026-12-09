package com.edb.my_applications_api.controller;

import com.edb.my_applications_api.entity.*;
import com.edb.my_applications_api.repository.*;
import org.springframework.beans.BeanUtils;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;

@RestController
@RequestMapping("/applications")
@CrossOrigin(origins = "http://localhost:4200")
public class ApplicationController {

  private static final Set<String> ALLOWED_ADMIN_STATUSES = Set.of(
    "Submitted", "Under Review", "Approved", "Rejected"
  );

  private static final String[] IGNORED_DETAIL_PROPS = {
    "id", "application", "lcpId", "blupId", "fspId", "fireId", "occupationId"
  };

  private final ApplicationRepository applicationRepository;
  private final PermitRepository permitRepository;
  private final TransactionTypeRepository transactionTypeRepository;
  private final ApplicantRepository applicantRepository;
  private final StatusRepository statusRepository;
  private final UserRepository userRepository;

  public ApplicationController(
    ApplicationRepository applicationRepository,
    PermitRepository permitRepository,
    TransactionTypeRepository transactionTypeRepository,
    ApplicantRepository applicantRepository,
    StatusRepository statusRepository,
    UserRepository userRepository) {
    this.applicationRepository = applicationRepository;
    this.permitRepository = permitRepository;
    this.transactionTypeRepository = transactionTypeRepository;
    this.applicantRepository = applicantRepository;
    this.statusRepository = statusRepository;
    this.userRepository = userRepository;
  }

  @GetMapping
  @Transactional(readOnly = true)
  public List<Application> getAllApplications() {
    return applicationRepository.findAll();
  }

  @GetMapping("/permits")
  @Transactional(readOnly = true)
  public List<Permit> getAllPermits() {
    return permitRepository.findAll();
  }

  @GetMapping("/transaction-types")
  @Transactional(readOnly = true)
  public List<TransactionType> getAllTransactionTypes() {
    return transactionTypeRepository.findAll();
  }

  @GetMapping("/applicants/user/{userId}")
  @Transactional(readOnly = true)
  public List<Applicant> getApplicantsByUser(@PathVariable Integer userId) {
    return applicantRepository.findAll().stream()
      .filter(a -> a.getUser() != null && userId.equals(a.getUser().getUserId()))
      .toList();
  }

  @PostMapping
  @Transactional
  public ResponseEntity<Application> createApplication(@RequestBody Application payload) {
    Application app = new Application();
    app.setCreatedDate(LocalDate.now());
    app.setApplicationNo(generateApplicationNo());
    populateApplicationFields(app, payload);
    return ResponseEntity.ok(applicationRepository.save(app));
  }

  @PutMapping("/{id}")
  @Transactional
  public ResponseEntity<Application> updateApplication(
    @PathVariable Integer id,
    @RequestBody Application payload) {
    return applicationRepository.findById(id)
      .map(existing -> {
        populateApplicationFields(existing, payload);
        return ResponseEntity.ok(applicationRepository.save(existing));
      })
      .orElse(ResponseEntity.notFound().build());
  }

  @PatchMapping("/{id}/status")
  @Transactional
  public ResponseEntity<?> updateApplicationStatus(
    @PathVariable Integer id,
    @RequestBody Map<String, String> payload
  ) {
    String rawStatus = payload.get("statusName") != null ? payload.get("statusName").trim() : "";
    Optional<String> validStatus = ALLOWED_ADMIN_STATUSES.stream()
      .filter(s -> s.equalsIgnoreCase(rawStatus))
      .findFirst();

    if (validStatus.isEmpty()) {
      return ResponseEntity.badRequest().body(Map.of(
        "message", "Status must be one of: " + ALLOWED_ADMIN_STATUSES
      ));
    }

    return applicationRepository.findById(id)
      .map(app -> {
        String canonical = validStatus.get();
        app.setStatus(resolveStatus(canonical, true));
        if ("Submitted".equalsIgnoreCase(canonical) && app.getSubmittedDate() == null) {
          app.setSubmittedDate(LocalDate.now());
        }
        return ResponseEntity.<Object>ok(applicationRepository.save(app));
      })
      .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND)
        .body(Map.of("message", "Application not found.")));
  }
  private Status resolveStatus(String statusName, boolean createIfMissing) {
    return statusRepository.findAll().stream()
      .filter(s -> s.getStatusName() != null && s.getStatusName().equalsIgnoreCase(statusName))
      .findFirst()
      .orElseGet(() -> {
        if (!createIfMissing) return null;
        Status created = new Status();
        created.setStatusName(statusName);
        return statusRepository.save(created);
      });
  }

  private <T> T copyDetail(T source, T existing, Supplier<T> factory) {
    T target = existing != null ? existing : factory.get();
    // Ensure primary keys and parent back-references are never overwritten by incoming JSON
    BeanUtils.copyProperties(source, target, IGNORED_DETAIL_PROPS);
    return target;
  }
  @DeleteMapping("/{id}")
  @Transactional
  public ResponseEntity<?> deleteApplication(@PathVariable Integer id) {
    return applicationRepository.findById(id)
      .map(app -> {
        String status = app.getStatus() != null ? app.getStatus().getStatusName() : "";
        if (!"Draft".equalsIgnoreCase(status) && !"Submitted".equalsIgnoreCase(status)) {
          return ResponseEntity.badRequest()
            .body("Only Draft or Submitted applications can be deleted.");
        }
        applicationRepository.delete(app);
        return ResponseEntity.noContent().build();
      })
      .orElse(ResponseEntity.notFound().build());
  }

  private void populateApplicationFields(Application target, Application source) {
    if (source.getApplicant() != null) {
      target.setApplicant(resolveApplicant(source.getApplicant(), target.getApplicant()));
    }

    if (source.getPermit() != null && source.getPermit().getPermitId() != null) {
      permitRepository.findById(source.getPermit().getPermitId()).ifPresent(target::setPermit);
    }

    if (source.getTransactionType() != null && source.getTransactionType().getTransactionTypeId() != null) {
      transactionTypeRepository.findById(source.getTransactionType().getTransactionTypeId())
        .ifPresent(target::setTransactionType);
    }

    String requestedStatus = (source.getStatus() != null && source.getStatus().getStatusName() != null)
      ? source.getStatus().getStatusName().trim()
      : "Draft";

    Status resolvedStatus = resolveStatus(requestedStatus, false);
    if (resolvedStatus != null) {
      target.setStatus(resolvedStatus);
    }

    if ("Submitted".equalsIgnoreCase(requestedStatus) && target.getSubmittedDate() == null) {
      target.setSubmittedDate(LocalDate.now());
    }

    if (hasAnyData(source.getLcpDetails())) {
      LcpDetails d = copyDetail(source.getLcpDetails(), target.getLcpDetails(), LcpDetails::new);
      d.setApplication(target);
      target.setLcpDetails(d);
    }
    if (hasAnyData(source.getBlupDetails())) {
      BlupDetails d = copyDetail(source.getBlupDetails(), target.getBlupDetails(), BlupDetails::new);
      d.setApplication(target);
      target.setBlupDetails(d);
    }
    if (hasAnyData(source.getFspDetails())) {
      FspDetails d = copyDetail(source.getFspDetails(), target.getFspDetails(), FspDetails::new);
      d.setApplication(target);
      target.setFspDetails(d);
    }
    if (hasAnyData(source.getFireDetails())) {
      FireDetails d = copyDetail(source.getFireDetails(), target.getFireDetails(), FireDetails::new);
      d.setApplication(target);
      target.setFireDetails(d);
    }
    if (hasAnyData(source.getOccupationDetails())) {
      OccupationDetails d = copyDetail(source.getOccupationDetails(), target.getOccupationDetails(), OccupationDetails::new);
      d.setApplication(target);
      target.setOccupationDetails(d);
    }
  }

  private boolean hasAnyData(Object detail) {
    if (detail == null) return false;
    if (detail instanceof LcpDetails d) {
      return isNotBlank(d.getSiteAddress()) || isNotBlank(d.getTitleDeedNumber())
        || d.getLandAreaSqm() != null || isNotBlank(d.getProposedLandUse());
    }
    if (detail instanceof BlupDetails d) {
      return isNotBlank(d.getSiteAddress()) || isNotBlank(d.getLocalAuthority())
        || isNotBlank(d.getDevelopmentCategory()) || isNotBlank(d.getNatureOfWorks())
        || d.getFloorAreaSqm() != null || d.getNumberOfFloors() != null;
    }
    if (detail instanceof FspDetails d) {
      return isNotBlank(d.getBuildingType()) || d.getNumberOfFloors() != null
        || isNotBlank(d.getAlarmSystemType()) || isNotBlank(d.getFireEngineerName());
    }
    if (detail instanceof FireDetails d) {
      return isNotBlank(d.getPremisesAddress()) || d.getOccupancyLoad() != null
        || d.getExtinguisherCount() != null || d.getEmergencyExits() != null
        || d.getLastInspectionDate() != null || Boolean.TRUE.equals(d.getHasSprinklerSystem());
    }
    if (detail instanceof OccupationDetails d) {
      return isNotBlank(d.getBlupReferenceNumber()) || d.getCompletionDate() != null
        || isNotBlank(d.getCertifiedArchitectName()) || isNotBlank(d.getIntendedOccupancyType());
    }
    return false;
  }

  private boolean isNotBlank(String s) {
    return s != null && !s.isBlank();
  }

  private Applicant resolveApplicant(Applicant incoming, Applicant existingApplicant) {
    Applicant resolved;
    if (incoming.getApplicantId() != null) {
      resolved = applicantRepository.findById(incoming.getApplicantId()).orElseGet(Applicant::new);
    } else if (existingApplicant != null) {
      resolved = existingApplicant;
    } else {
      resolved = new Applicant();
    }

    if (incoming.getFirstName() != null) resolved.setFirstName(incoming.getFirstName().trim());
    if (incoming.getLastName() != null) resolved.setLastName(incoming.getLastName().trim());
    if (incoming.getNicOrPassport() != null) resolved.setNicOrPassport(incoming.getNicOrPassport().trim());
    if (incoming.getEmail() != null) resolved.setEmail(incoming.getEmail().trim());
    if (incoming.getPhoneNumber() != null) resolved.setPhoneNumber(incoming.getPhoneNumber().trim());
    if (incoming.getAddress() != null) resolved.setAddress(incoming.getAddress().trim());

    if (incoming.getUser() != null && incoming.getUser().getUserId() != null) {
      userRepository.findById(incoming.getUser().getUserId()).ifPresent(resolved::setUser);
    }

    Company incomingCompany = incoming.getCompany();
    if (incomingCompany != null
      && isNotBlank(incomingCompany.getCompanyName())
      && isNotBlank(incomingCompany.getBrn())) {
      String cleanBrn = incomingCompany.getBrn().trim();
      String cleanName = incomingCompany.getCompanyName().trim();

      // Check if this applicant already has a company, or if another record owns this BRN
      Company existingByBrn = applicantRepository.findAll().stream()
        .map(Applicant::getCompany)
        .filter(c -> c != null && cleanBrn.equalsIgnoreCase(c.getBrn()))
        .findFirst()
        .orElse(null);

      if (existingByBrn != null) {
        // Update the existing managed Company row in-place so no duplicate INSERT occurs
        existingByBrn.setCompanyName(cleanName);
        resolved.setCompany(existingByBrn);
      } else {
        Company company = resolved.getCompany() != null ? resolved.getCompany() : new Company();
        company.setCompanyName(cleanName);
        company.setBrn(cleanBrn);
        resolved.setCompany(company);
      }
    } else if (incomingCompany == null) {
      resolved.setCompany(null);
    }

    return applicantRepository.save(resolved);
  }

  private synchronized String generateApplicationNo() {
    String maxAppNo = applicationRepository.findMaxSequentialAppNo();
    int nextNum = 1;
    if (maxAppNo != null && maxAppNo.startsWith("APP-")) {
      try {
        nextNum = Integer.parseInt(maxAppNo.substring(4)) + 1;
      } catch (NumberFormatException ignored) {
        nextNum = (int) applicationRepository.count() + 1;
      }
    }
    return String.format("APP-%03d", nextNum);
  }
}
