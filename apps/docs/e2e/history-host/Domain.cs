using System.Text.Json;
using System.Text.Json.Serialization;
using Tarol.Changes;
using Tarol.Changes.AspNetCore;
using Tarol.Primitives;
using Tarol.Results;
using Tarol.StronglyTypedId;
using Tarol.Validations;

namespace HistoryHost;

/// <summary>What kind of thing an item is (an enum value in the history).</summary>
[JsonConverter(typeof(JsonStringEnumConverter<ItemKind>))]
public enum ItemKind
{
    /// <summary>A lamp.</summary>
    Light,

    /// <summary>A desk or a chair.</summary>
    Furniture,
}

/// <summary>An item of an inventory: opened with a name, a kind and tags, renamed, retired (a step without fields).</summary>
public partial class Item : AggregateRoot<Item>
{
    public string Name { get; private set; } = "";
    public ItemKind Kind { get; private set; }
    public IReadOnlyList<string> Tags { get; private set; } = [];
    public bool Retired { get; private set; }

    public static Result<Item> Open(string name, ItemKind kind, IReadOnlyList<string> tags, DateTimeOffset now)
    {
        var item = new Item(Id<Item>.New(now));
        item.Raise(new Opened(name, kind, tags));
        return item;
    }

    public Result Rename(string name) => Raise(new Renamed(name));

    public Result Retire() => Retired ? Error.Conflict("Item.Retired", "The item is retired.") : Raise(new WasRetired());

    public sealed record Opened(string Name, ItemKind Kind, IReadOnlyList<string> Tags) : Event;

    public sealed record Renamed(string Name) : Event;

    // a lifecycle step: the fact is the event itself (alias item.was_retired)
    public sealed record WasRetired : Event;

    private void On(Opened e) => (Name, Kind, Tags) = (e.Name, e.Kind, e.Tags);

    private void On(Renamed e) => Name = e.Name;

    private void On(WasRetired e) => Retired = true;
}

[Endpoint("POST /items", Policy = "items")]
public sealed partial record OpenItem(string Name, ItemKind Kind, IReadOnlyList<string> Tags) : ICreation<Item>, IValidatable
{
    public Result<Item> Execute(ChangeContext context) => Item.Open(Name, Kind, Tags, context.Now);
}

[Endpoint("POST /items/{item}/name", Policy = "items")]
public sealed partial record RenameItem(Id<Item> Item, string Name) : IChange<Item>, IValidatable
{
    public Result Execute(Item item, ChangeContext context) => item.Rename(Name);
}

[Endpoint("POST /items/{item}/retire", Policy = "items")]
public sealed partial record RetireItem(Id<Item> Item) : IChange<Item>, IValidatable
{
    public Result Execute(Item item, ChangeContext context) => item.Retire();
}

[JsonSourceGenerationOptions(JsonSerializerDefaults.Web)]
[JsonSerializable(typeof(Item.Opened)), JsonSerializable(typeof(Item.Renamed)), JsonSerializable(typeof(Item.WasRetired))]
[JsonSerializable(typeof(OpenItem)), JsonSerializable(typeof(RenameItem)), JsonSerializable(typeof(RetireItem))]
public sealed partial class HostJson : JsonSerializerContext;
