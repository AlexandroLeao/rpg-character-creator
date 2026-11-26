@api @FR06
Feature: Protected character access requires a valid session
  Scenario Outline: Reject unauthorized character access
    Given the isolated local API is available
    When a guest requests their character with <credential> credentials
    Then the API returns HTTP 401

    Examples:
      | credential |
      | missing    |
      | invalid    |
