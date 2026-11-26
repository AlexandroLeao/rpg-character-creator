describe('AF06 synthetic preflight', () => {
  it('renders a local fixture and validates the UI', () => {
    cy.intercept('GET','/api/probe',{fixture:'probe.json'}).as('fixture');
    cy.visit('/');
    cy.get('#load').click();
    cy.wait('@fixture').its('response.statusCode').should('eq',200);
    cy.get('#name').should('have.text','AF06 Synthetic Fixture');
    cy.get('#name').should('be.visible');
    cy.window().its('innerWidth').should('eq',390);
  });
});
