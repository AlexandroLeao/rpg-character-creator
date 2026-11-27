package adventure.qa;

import java.io.File;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.*;
import org.openqa.selenium.chrome.*;
import org.openqa.selenium.support.ui.WebDriverWait;
import static org.junit.jupiter.api.Assertions.*;

class FunctionalTest {
    private static final String WEB="http://127.0.0.1:5173/";
    record Account(String email,String password) {}
    static Account account(int i) throws Exception {
        String[] v=Files.readAllLines(Path.of(System.getenv("AF09_ACCOUNTS"))).get(i).split("\t",-1);
        return new Account(v[0],v[1]);
    }
    static void mark(String s) throws Exception {
        Files.writeString(Path.of(System.getenv("AF09_STAGES")),s+"\n",StandardOpenOption.CREATE,StandardOpenOption.APPEND);
    }
    static final class Browser implements AutoCloseable {
        final ChromeDriverService service;
        final ChromeDriver d;
        final WebDriverWait wait;
        final Path profile;
        Browser() throws Exception {
            profile=Files.createTempDirectory(Path.of(System.getenv("TMPDIR")),"af09-profile-");
            ChromeOptions o=new ChromeOptions();
            o.setBinary(System.getenv("AF09_CHROME"));
            o.addArguments("--headless","--disable-background-networking","--disable-component-update","--no-first-run","--lang=en-US","--window-size=1280,900","--user-data-dir="+profile);
            service=new ChromeDriverService.Builder().usingDriverExecutable(new File(System.getenv("AF09_DRIVER"))).usingAnyFreePort().build();
            ChromeDriver tmp=null;
            try {
                tmp=new ChromeDriver(service,o);
                tmp.manage().timeouts().pageLoadTimeout(Duration.ofSeconds(30));
                tmp.get("chrome://sandbox/");
                String s=tmp.findElement(By.tagName("body")).getText();
                assertTrue(s.matches("(?is).*Seccomp-BPF sandbox\\s+Yes.*"),"Seccomp sandbox not confirmed");
                assertTrue(s.matches("(?is).*PID namespaces\\s+Yes.*"),"PID sandbox not confirmed");
                assertTrue(s.matches("(?is).*Network namespaces\\s+Yes.*"),"Network sandbox not confirmed");
            } catch (Exception|AssertionError e) {
                try { if(tmp!=null) tmp.quit(); } finally { service.stop(); }
                throw e;
            }
            d=tmp; wait=new WebDriverWait(d,Duration.ofSeconds(30));
        }
        WebElement named(String selector,String name,boolean enabled) {
            return wait.ignoring(StaleElementReferenceException.class).until(x -> {
                for(WebElement e:x.findElements(By.cssSelector(selector)))
                    if(e.isDisplayed() && (!enabled||e.isEnabled()) && e.getAccessibleName().trim().equalsIgnoreCase(name))return e;
                return null;
            });
        }
        void button(String name) {
            wait.ignoring(StaleElementReferenceException.class).ignoring(ElementClickInterceptedException.class).until(x->{named("button,[role=button]",name,true).click();return true;});
        }
        void heading(String name) { named("h1,h2,h3,h4,h5,h6,[role=heading]",name,false); }
        void absentHeading(String name) {
            assertFalse(d.findElements(By.cssSelector("h1,h2,h3,h4,h5,h6,[role=heading]")).stream().anyMatch(e->e.isDisplayed()&&e.getAccessibleName().trim().equalsIgnoreCase(name)),"Unexpected other account character");
        }
        void fill(String id,String value) {
            WebElement e=wait.until(x->{WebElement q=x.findElement(By.id(id));return q.isDisplayed()&&q.isEnabled()?q:null;});
            e.clear(); e.sendKeys(value);
        }
        public void close() throws Exception {
            try { d.quit(); } finally { service.stop(); }
            try(var paths=Files.walk(profile)){for(Path p:paths.sorted(Comparator.reverseOrder()).toList())Files.deleteIfExists(p);}
        }
    }
    // Page objects separate the application UI from WebDriver lifecycle.
    static final class AuthPage {
        private final Browser b;
        AuthPage(Browser b) { this.b=b; }
        void openLogin() { b.d.get(WEB); b.button("PRESS START"); b.wait.until(x->x.findElement(By.id("email")).isDisplayed()); }
        void switchToPortuguese() { b.button("Português"); }
        void switchToEnglish() { b.button("English"); }
        void expectSignIn() { b.heading("Sign In"); }
        void expectEntrar() { b.heading("Entrar"); }
        void submit(Account a,String password) { b.fill("email",a.email()); b.fill("password",password); b.button("Entrar"); }
        void retryPassword(String password) { b.fill("password",password); b.button("Entrar"); }
        void expectInvalidLogin() { b.wait.until(x->x.findElements(By.cssSelector("[role=alert]")).stream().anyMatch(e->e.isDisplayed()&&e.getText().toLowerCase(Locale.ROOT).contains("não foi possível entrar"))); }
        void loginPt(Account a) { openLogin(); switchToPortuguese(); submit(a,a.password()); b.heading("MEU PERSONAGEM"); }
        void expectEnglishDocument() { assertEquals("en",b.d.findElement(By.tagName("html")).getDomAttribute("lang")); }
    }
    static final class CharacterPage {
        private final Browser b;
        CharacterPage(Browser b) { this.b=b; }
        void expectEmptyPt() { b.named("button","Criar Personagem",true); }
        void expectEmptyEn() { b.named("button","Create Character",true); }
        void expectAbsent(String name) { b.absentHeading(name); }
        void create(String name) {
            b.button("Criar Personagem");b.heading("01 / 06");b.button("Mago");b.fill("character-name",name);b.button("CONTINUAR");
            b.heading("02 / 06");b.button("Elfo");b.button("Estudioso");b.button("CONTINUAR");
            b.heading("03 / 06");b.button("Espada");b.button("Selo Arcano");b.button("CONTINUAR");
            b.heading("04 / 06");b.button("Corajoso");b.button("Fogo");b.button("CONTINUAR");
            b.heading("05 / 06");b.button("Coruja");b.button("Proteção");b.button("CONTINUAR");
            b.heading("06 / 06");b.button("SALVAR");b.heading(name);
        }
        void reload(String name) { b.d.navigate().refresh();b.heading(name); }
    }
    @Test void languageAndAuthentication() throws Exception {
        mark("T01: starting");
        try(Browser b=new Browser()) {
            AuthPage auth=new AuthPage(b); CharacterPage character=new CharacterPage(b);
            mark("T01: sandbox confirmed");
            auth.openLogin();auth.expectSignIn();auth.switchToPortuguese();auth.expectEntrar();
            Account a=account(0);auth.submit(a,"Incorrect-local-test-password!");
            auth.expectInvalidLogin();mark("T01: invalid login rejected");
            auth.retryPassword(a.password());character.expectEmptyPt();auth.switchToEnglish();character.expectEmptyEn();
            auth.expectEnglishDocument();mark("T01: passed");
        }
    }
    @Test void creationAndPersistence() throws Exception {
        mark("T02: starting");
        try(Browser b=new Browser()) {
            AuthPage auth=new AuthPage(b); CharacterPage character=new CharacterPage(b);
            auth.loginPt(account(1));mark("T02: login passed");character.create("LUNA AF09");mark("T02: six stages and save passed");character.reload("LUNA AF09");mark("T02: passed");
        }
    }
    @Test void accountIsolation() throws Exception {
        mark("T03: starting");
        try(Browser a=new Browser();Browser b=new Browser()) {
            AuthPage authA=new AuthPage(a),authB=new AuthPage(b);
            CharacterPage charA=new CharacterPage(a),charB=new CharacterPage(b);
            authA.loginPt(account(2));charA.create("AURORA AF09");mark("T03: A saved");
            authB.loginPt(account(3));charB.expectEmptyPt();charB.expectAbsent("AURORA AF09");charB.create("ORION AF09");mark("T03: B saved");
            charA.reload("AURORA AF09");charA.expectAbsent("ORION AF09");charB.reload("ORION AF09");charB.expectAbsent("AURORA AF09");mark("T03: passed");
        }
    }
}
