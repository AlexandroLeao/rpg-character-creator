@ui
Feature: Manage one fictional character per authenticated account
  @FR13 @FR15 @FR28 @FR33 @FR08 @FR16
  Scenario: Review a six-stage draft and save explicitly
    Given a disposable account without a saved character
    When I complete the six stages for "Luna BDD" and revisit an earlier stage
    Then the draft is preserved and no save request has been made
    When I explicitly save the character
    Then "Luna BDD" remains visible after reload

  @FR17
  Scenario: Cancel an edit and then save a deliberate update
    Given a disposable account with a saved character named "Luna BDD"
    When I change the name to "Discarded BDD" and cancel the edit
    Then "Luna BDD" remains visible after reload
    When I edit the character name to "Luna Nova" and save
    Then "Luna Nova" remains visible after reload

  @FR18
  Scenario: Delete only after confirmation and keep the account
    Given a disposable account with a saved character named "Luna BDD"
    When I open character deletion and cancel it
    Then "Luna BDD" remains visible after reload
    When I confirm character deletion
    Then I can create another character after signing in again

  @BR05
  Scenario: Separate accounts cannot see each other's characters
    Given a disposable account with a saved character named "Aurora BDD"
    When a second disposable account signs in and saves "Orion BDD"
    Then both accounts see only their own saved character
